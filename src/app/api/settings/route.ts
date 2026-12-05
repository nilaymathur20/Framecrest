import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ok } from "@/lib/api";

export async function GET() {
  const settings = await db.settings.findUnique({ where: { id: "singleton" } });
  if (!settings) {
    return NextResponse.json({ error: "Settings not found" }, { status: 404 });
  }
  // socialLinks is stored as JSON; return it as an object.
  return ok({
    contactEmail: settings.contactEmail,
    socialLinks: (settings.socialLinks ?? {}) as Record<string, string>,
  });
}