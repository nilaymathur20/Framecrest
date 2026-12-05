import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { db } from "@/lib/db";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const messages = await db.message.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json({ messages });
}