import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { fail, fromZodError } from "@/lib/api";
import { publicHiring } from "@/lib/hiring-config";
import { hiringJson, hiringOrigin, hiringRate } from "@/lib/hiring-protection";
import { hiringUploadInput } from "@/lib/hiring-shared";
import { signHiringPut } from "@/lib/hiring-storage";

export async function POST(request: Request) {
  if (!hiringOrigin(request)) return fail("Request origin is not allowed", 403);
  if (!hiringRate(request, "upload")) return fail("Too many uploads. Please try again later.", 429);
  const parsed = hiringUploadInput.safeParse(await hiringJson(request, 2048));
  if (!parsed.success) return fromZodError(parsed.error);
  const settings = await publicHiring();
  const { type, mime, kind, session } = parsed.data;
  if (!settings.open[type]) return fail(settings.closedMessage, 409);
  if (!settings.filesAvailable) return fail("Private uploads are unavailable. You can add a link instead.", 503);
  if ((type === "CREW" && (mime !== "application/pdf" || kind !== "resume")) ||
    (type === "TEAM" && ((mime === "application/pdf") !== ["resume", "script"].includes(kind)))) {
    return fail("This file does not match the selected attachment type.", 422);
  }
  const id = randomUUID();
  const file = { ...parsed.data, id, key: `pending/${id}` };
  if (await db.hiringUpload.count({ where: { session } }) >= 12) return fail("Too many files selected in this application.", 429);
  const uploadUrl = await signHiringPut(id, file);
  await db.hiringUpload.create({ data: file });
  return NextResponse.json({ id, uploadUrl }, { headers: { "Cache-Control": "no-store" } });
}
