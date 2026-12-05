import { createHmac } from "node:crypto";
import { after, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { fail, fromZodError } from "@/lib/api";
import { hiringSettings, publicHiring } from "@/lib/hiring-config";
import { hiringJson, hiringOrigin, hiringRate, verifyTurnstile } from "@/lib/hiring-protection";
import { availableHiringAttachments, hiringMeta, hiringSteps } from "@/lib/hiring-shared";
import { deleteHiringFile, hiringFileContent, storeHiringFile } from "@/lib/hiring-storage";
import { sendHiringEmail } from "@/lib/hiring-email";

export const maxDuration = 45;

export async function POST(request: Request, { params }: { params: Promise<{ type: string }> }) {
  const typeParam = (await params).type;
  if (typeParam !== "crew" && typeParam !== "team") return fail("Application path not found", 404);
  const type = typeParam === "crew" ? "CREW" : "TEAM";
  if (!hiringOrigin(request)) return fail("Request origin is not allowed", 403);

  const body = await hiringJson(request);
  const meta = hiringMeta.safeParse(body);
  if (!meta.success) return fromZodError(meta.error);
  const { requestId, uploadSession, uploads, company, token } = meta.data;
  if (company) return fail("This application could not be submitted.", 400);
  const existing = await db.application.findUnique({ where: { requestId }, select: { ref: true, type: true } });
  if (existing?.type === type) return NextResponse.json({ ref: existing.ref }, { status: 200 });
  if (!hiringRate(request, "submit")) return fail("Too many submissions. Please try again in an hour.", 429);

  const config = await publicHiring();
  if (!config.open[type]) return fail(config.closedMessage, 409);
  const draft = body as { primaryRole?: unknown };
  const role = config.roles[type].find(({ name }) => name === draft.primaryRole);
  if (!role) return fail("Choose an available role", 422, { details: { primaryRole: "Choose an available role" } });
  const steps = hiringSteps(type, role.fields).map((schema) => schema.safeParse(body));
  const issues = steps.flatMap((step) => step.success ? [] : step.error.issues);
  if (issues.length) return fromZodError({ issues });
  const [who, craft, work] = steps.map((step) => step.data) as [
    { name: string; email: string; phoneCode: string; phone: string; city: string; adult: true; stageName?: string; languages?: string[] },
    { primaryRole: string; otherRole: string; otherRoles: string[]; experience: string; ownsEquipment?: string; equipment?: string; roleDetails?: Record<string, string> },
    { availability: string; dates?: string },
  ];
  if (craft.otherRoles.some((name) => name === craft.primaryRole || !config.roles[type].some((item) => item.name === name))) {
    return fail("Check other roles", 422, { details: { otherRoles: "Choose other roles from this hiring path" } });
  }
  if (!await verifyTurnstile(token, requestId)) {
    return fail("The spam check did not pass. Complete the verification and try again.", 422);
  }
  const pending = uploads.length ? await db.hiringUpload.findMany({
    where: { id: { in: uploads }, session: uploadSession, type, createdAt: { gt: new Date(Date.now() - 86400000) } },
  }) : [];
  const allowedAttachments = availableHiringAttachments(type, role.fields);
  if (pending.length !== uploads.length || pending.some((file) =>
    !allowedAttachments.some((kind) => file.kind === kind.kind && kind.accept.split(",").includes(file.mime))) ||
    allowedAttachments.some((kind) => pending.filter((file) => file.kind === kind.kind).length > kind.max)) {
    return fail("Check your attachments and upload them again if they expired.", 422);
  }
  if (role.fields === "writer" && !craft.roleDetails?.writingSample && !pending.some(({ kind }) => kind === "script")) {
    return fail("Add a writing sample link or script PDF.", 422, { details: { "roleDetails.writingSample": "Add a link or upload a script PDF" } });
  }
  if (role.fields === "artist" && !craft.roleDetails?.artPortfolio && !pending.some(({ kind }) => kind === "portfolio")) {
    return fail("Add an artwork portfolio link or image.", 422, { details: { "roleDetails.artPortfolio": "Add a link or upload an artwork image" } });
  }

  let processed: Buffer[];
  try { processed = await Promise.all(pending.map(hiringFileContent)); }
  catch { return fail("An attachment could not be verified. Remove it and upload a valid file.", 422); }

  const stored: string[] = [];
  const primaryRole = role.name === "Other" ? craft.otherRole : role.name;
  const hashSecret = process.env.HIRING_HASH_SECRET ?? process.env.JWT_SECRET;
  if (!hashSecret || hashSecret.length < 32) return fail("Applications are temporarily unavailable.", 503);
  const emailHash = createHmac("sha256", hashSecret).update("application-email:" + who.email).digest("hex");
  const { name, email, phoneCode, phone, city, ...identity } = who;
  const details = JSON.parse(JSON.stringify({
    ...identity, ...craft, ...work,
    ...((craft.ownsEquipment === "No") ? { equipment: "" } : {}),
    ...(work.availability !== "Specific dates" ? { dates: "" } : {}),
    roleFieldSet: role.fields,
  })) as Prisma.InputJsonObject;

  try {
    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(71241, hashtext(${requestId}))`;
      const replay = await tx.application.findUnique({ where: { requestId }, select: { ref: true, type: true } });
      if (replay) return replay.type === type ? { ref: replay.ref, created: false } : null;
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(71242, hashtext(${emailHash}))`;
      const duplicate = await tx.application.findFirst({ where: {
        emailHash, type, primaryRole: { equals: primaryRole, mode: "insensitive" },
        createdAt: { gte: new Date(Date.now() - 86400000) },
      }, select: { id: true } });
      if (duplicate) return null;
      const [{ seq }] = await tx.$queryRaw<{ seq: bigint }[]>`SELECT nextval('"HiringReference"') AS seq`;
      const ref = `FC-${type}-${String(seq).padStart(4, "0")}`;
      const attachments = [];
      for (const [index, file] of pending.entries()) {
        const key = `applications/${ref}/${file.id}`;
        await storeHiringFile(key, file.mime, processed[index]);
        stored.push(key);
        const extension = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[file.mime];
        const cleanedName = file.filename.replace(/[\\/\r\n\0]/g, "_").replace(/\.[^.]{1,10}$/, "");
        attachments.push({ key, filename: cleanedName + "." + extension, kind: file.kind, size: processed[index].length, mime: file.mime });
      }
      await tx.application.create({ data: {
        ref, type, requestId, name, email, phone: phoneCode + phone, city, primaryRole,
        experience: craft.experience, tags: [], details, consentAt: new Date(), emailHash,
        attachments: { create: attachments }, events: { create: { actor: "Applicant", action: "submitted" } },
      } });
      return { ref, created: true };
    }, { timeout: 30000 });

    if (!result) return fail("An application for this role was already submitted recently.", 409);
    if (result.created) after(async () => {
      // Keep a pending record when storage cleanup fails so the scheduled job can retry.
      for (const file of pending) {
        try { await deleteHiringFile(file.key); await db.hiringUpload.deleteMany({ where: { id: file.id } }); }
        catch { console.error("Could not clean a staged hiring upload"); }
      }
      const settings = await hiringSettings();
      await Promise.all([
        sendHiringEmail(settings.notifyEmails, `New Framecrest application · ${result.ref}`, "A new application is available in the private Framecrest admin.", `${result.ref}-team`),
        settings.confirmEmailEnabled ? sendHiringEmail([email], `Framecrest application received · ${result.ref}`,
          `${settings.confirmationText}\n\nYour reference is ${result.ref}.`, `${result.ref}-applicant`) : Promise.resolve(),
      ]);
    });
    return NextResponse.json({ ref: result.ref }, { status: result.created ? 201 : 200, headers: { "Cache-Control": "no-store" } });
  } catch {
    // A committed request can be retried safely if the response is interrupted.
    const committed = await db.application.findUnique({ where: { requestId }, select: { ref: true } }).catch(() => null);
    if (committed) return NextResponse.json(committed);
    await Promise.allSettled(stored.map(deleteHiringFile));
    return fail("The application could not be saved. Try again.", 503);
  }
}
