import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { contactSchema } from "@/lib/validation";
import { hiringJson, hiringOrigin, hiringRate, verifyTurnstile } from "@/lib/hiring-protection";
import { fail, fromZodError } from "@/lib/api";

export async function POST(request: Request) {
  if (!hiringOrigin(request)) return fail("Request origin is not allowed", 403);
  if (!hiringRate(request, "contact")) {
    return NextResponse.json({ error: "Too many messages. Please try again later." },
      { status: 429, headers: { "Retry-After": "3600" } });
  }
  const body = await hiringJson(request, 64_000);
  if (!body) return fail("The message is unreadable or too large", 400);
  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) return fromZodError(parsed.error);
  const { name, email, subject, message, company, token } = parsed.data;
  if (company) return NextResponse.json({ ok: true });
  if (process.env.TURNSTILE_SECRET_KEY && !await verifyTurnstile(token, randomUUID(), "contact")) {
    return fail("Complete the spam check, then try again", 422);
  }
  const row = await db.message.create({ data: { name, email, subject: subject || null, message } });
  return NextResponse.json({ ok: true, id: row.id }, { status: 201 });
}
