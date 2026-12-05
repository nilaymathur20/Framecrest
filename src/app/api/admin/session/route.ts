import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/require-admin";

/**
 * GET /api/admin/session
 * Returns the signed-in admin's email, or 401. Used by the shell to know
 * whether a session is still valid (and to show the right UI).
 */
export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const [unread, applications, reviews, replies] = await Promise.all([
    db.message.count({ where: { read: false } }), db.application.count({ where: { status: "NEW" } }),
    db.review.count({ where: { status: { in: ["PENDING", "FLAGGED"] } } }),
    db.reply.count({ where: { status: { in: ["PENDING", "FLAGGED"] } } }),
  ]);
  return NextResponse.json({ email: auth.email, unread, applications, reviews: reviews + replies });
}