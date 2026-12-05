import { NextResponse } from "next/server";
import { getAdminSession } from "./auth";

export type AdminContext = { email: string };

/**
 * Returns either the session context or a ready-to-return 401 response.
 *
 * Usage:
 *   const auth = await requireAdmin();
 *   if (auth instanceof NextResponse) return auth;
 *   // auth.email is available here
 */
export async function requireAdmin(): Promise<AdminContext | NextResponse> {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return { email: session.email };
}