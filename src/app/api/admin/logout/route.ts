import { NextResponse } from "next/server";
import { ADMIN_COOKIE, sessionCookie } from "@/lib/auth";
import { requireAdmin } from "@/lib/require-admin";

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const response = NextResponse.redirect(new URL("/adminframe/login", request.url), 303);
  response.cookies.set(ADMIN_COOKIE, "", sessionCookie(0));
  return response;
}
