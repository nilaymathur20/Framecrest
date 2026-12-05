import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ok } from "@/lib/api";

export async function GET() {
  const about = await db.about.findUnique({ where: { id: "singleton" } });
  if (!about) {
    return NextResponse.json({ error: "About content not found" }, { status: 404 });
  }
  return ok(about);
}