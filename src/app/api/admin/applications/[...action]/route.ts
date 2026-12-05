import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/require-admin";
import { fail, fromZodError } from "@/lib/api";
import { db } from "@/lib/db";
import { applicationOrder, applicationStats, applicationWhere, changeApplications, parseApplicationFilters, readApplication, reviewActor, reviewUpdate } from "@/lib/application-review";
import { hiringJson } from "@/lib/hiring-protection";
import { flushHiringFileDeletions, removeApplications } from "@/lib/hiring-cleanup";
import { hiringDisposition, readHiringFile, signHiringGet, verifyLocalFile } from "@/lib/hiring-storage";

type Context = { params: Promise<{ action: string[] }> };
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const idSchema = z.string().regex(/^[a-z0-9]{16,60}$/i);
const noteInput = z.object({ body: z.string().trim().min(1, "Enter a note").max(3000), reviewer: z.string().trim().max(120).optional() });
const bulk = z.object({ ids: z.array(idSchema).min(1).max(200), change: reviewUpdate });

function cell(value: unknown) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[\t\r\n]|^\s*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export async function GET(request: NextRequest, { params }: Context) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const [id, sub, item, ...rest] = (await params).action;
  const query = request.nextUrl.searchParams;
  if (rest.length) return fail("Not found", 404);
  if (id === "stats" && !sub) return json(await applicationStats());
  if (id === "export" && !sub) {
    const filters = parseApplicationFilters(Object.fromEntries(query));
    if (!filters.success) return fromZodError(filters.error);
    const selection = query.get("ids")?.split(",");
    if (selection && !z.array(idSchema).max(200).safeParse(selection).success) return fail("Invalid selection", 400);
    const where = { AND: [applicationWhere(filters.data), ...(selection ? [{ id: { in: selection } }] : [])] };
    const count = await db.application.count({ where });
    if (count > 10000) return fail("Narrow the filters before exporting more than 10,000 applications.", 422);
    const rows = await db.application.findMany({ where, orderBy: applicationOrder(filters.data.sort),
      select: { ref: true, type: true, name: true, email: true, phone: true, city: true, primaryRole: true, experience: true,
        status: true, rating: true, assignedTo: true, tags: true, details: true, createdAt: true } });
    const output = [
      ["Reference", "Type", "Name", "Email", "Phone", "City", "Role", "Experience", "Status", "Rating", "Reviewer", "Tags", "Answers and links", "Applied"],
      ...rows.map((r) => [r.ref, r.type, r.name, r.email, r.phone, r.city, r.primaryRole, r.experience, r.status, r.rating,
        r.assignedTo, r.tags.join(", "), JSON.stringify(r.details), r.createdAt.toISOString()]),
    ].map((row) => row.map(cell).join(",")).join("\r\n");
    return new Response(output + "\r\n", { headers: { "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="framecrest-applications.csv"', "Cache-Control": "private, no-store" } });
  }
  if (!idSchema.safeParse(id).success) return fail("Not found", 404);
  if (sub === "files" && item && idSchema.safeParse(item).success) {
    const file = await db.attachment.findFirst({ where: { id: item, applicationId: id } });
    if (!file) return fail("File not found", 404);
    const download = query.get("download") === "1";
    try {
      if (query.get("mode") === "content") {
        if (!verifyLocalFile(`get:${file.id}:${download}`, query.get("token"), query.get("expires"))) return fail("File link expired", 403);
        return new Response(new Uint8Array(await readHiringFile(file)), { headers: {
          "Content-Type": file.mime, "Content-Disposition": hiringDisposition(file.filename, download),
          "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
        } });
      }
      const redirect = NextResponse.redirect(new URL(await signHiringGet(id, file, download), request.url));
      redirect.headers.set("Cache-Control", "private, no-store");
      return redirect;
    } catch { return fail("File is unavailable", 404); }
  }
  if (sub) return fail("Not found", 404);
  const row = await readApplication(id);
  if (!row) return fail("Application not found", 404);
  const { emailHash: _hash, requestId: _request, ...application } = row;
  return json({ application });
}

export async function PATCH(request: Request, { params }: Context) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const [id, sub] = (await params).action;
  if (sub) return fail("Not found", 404);
  const body = await hiringJson(request);
  if (id === "bulk") {
    const parsed = bulk.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);
    const change = parsed.data.change;
    const actor = await reviewActor(auth.email, change.reviewer, change.assignedTo);
    if (!actor) return fail("Choose a configured reviewer", 422);
    return json({ count: await changeApplications(parsed.data.ids, change, actor) });
  }
  if (!idSchema.safeParse(id).success) return fail("Not found", 404);
  const parsed = reviewUpdate.safeParse(body);
  if (!parsed.success) return fromZodError(parsed.error);
  const actor = await reviewActor(auth.email, parsed.data.reviewer, parsed.data.assignedTo);
  if (!actor) return fail("Choose a configured reviewer", 422);
  const count = await changeApplications([id], parsed.data, actor);
  return count ? json({ ok: true }) : fail("Application not found", 404);
}

export async function POST(request: Request, { params }: Context) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const [id, sub, item] = (await params).action;
  if (sub !== "notes" || item || !idSchema.safeParse(id).success) return fail("Not found", 404);
  const input = noteInput.safeParse(await hiringJson(request));
  if (!input.success) return fromZodError(input.error);
  const author = await reviewActor(auth.email, input.data.reviewer);
  if (!author) return fail("Choose a configured reviewer", 422);
  const note = await db.$transaction(async (tx) => {
    if (!await tx.application.findUnique({ where: { id }, select: { id: true } })) return null;
    await tx.applicationEvent.create({ data: { applicationId: id, actor: author, action: "noted" } });
    return tx.applicationNote.create({ data: { applicationId: id, author, body: input.data.body } });
  });
  return note ? json({ note }, 201) : fail("Application not found", 404);
}

export async function DELETE(_request: Request, { params }: Context) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const [id, sub, item, ...rest] = (await params).action;
  if (!idSchema.safeParse(id).success || rest.length) return fail("Not found", 404);
  if (sub === "notes" && item && idSchema.safeParse(item).success) {
    const deleted = await db.$transaction(async (tx) => {
      const { count } = await tx.applicationNote.deleteMany({ where: { id: item, applicationId: id } });
      if (count) await tx.applicationEvent.create({ data: { applicationId: id, actor: auth.email, action: "note_removed" } });
      return count;
    });
    return deleted ? json({ ok: true }) : fail("Note not found", 404);
  }
  if (sub) return fail("Not found", 404);
  const count = await removeApplications({ id });
  if (!count) return fail("Application not found", 404);
  after(() => flushHiringFileDeletions().catch(() => console.error("Hiring file cleanup failed")));
  return json({ ok: true });
}
