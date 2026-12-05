import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { ADMIN_COOKIE, sessionCookie, signAdminSession } from "@/lib/auth";
import { loginSchema } from "@/lib/validation";
import {
  clientIp,
  clearAttempts,
  rateLimitGuard,
  recordFailedAttempt,
} from "@/lib/rate-limit";
import bcrypt from "bcryptjs";

// Route handlers are not cached by default, so auth responses are per-request.

/**
 * A real bcrypt hash used only to equalize timing when the email doesn't match,
 * so the response does not reveal whether an account exists.
 */
const DUMMY_HASH =
  "$2b$12$U.83liQcQiRcceFM0vxU4uzCrNg7Uvyc9cVQzpIBheMgDL4NAPJbC";

export async function POST(req: Request) {
  const ip = clientIp(req);
  const contentType = req.headers.get("content-type") ?? "";
  const isForm =
    contentType.includes("application/x-www-form-urlencoded") ||
    contentType.includes("multipart/form-data");

  const blocked = rateLimitGuard(`login:${ip}`);
  if (blocked) {
    if (isForm) redirect("/adminframe/login?error=locked");
    return blocked;
  }

  let body: unknown = null;
  if (isForm) {
    const form = await req.formData();
    body = { email: form.get("email"), password: form.get("password") };
  } else {
    body = await req.json().catch(() => null);
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    if (isForm) redirect("/adminframe/login?error=invalid");
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid credentials",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 422 }
    );
  }

  const { email, password } = parsed.data;

  const expectedEmail = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const expectedHash = process.env.ADMIN_PASSWORD_HASH ?? "";

  const emailMatches = email.trim().toLowerCase() === expectedEmail;

  // Always run a bcrypt compare to keep timing consistent.
  const passwordMatches = await bcrypt.compare(
    password,
    emailMatches ? expectedHash : DUMMY_HASH
  );

  if (!emailMatches || !passwordMatches || !expectedHash) {
    console.warn("Admin sign-in failed", { ip, at: new Date().toISOString() });
    recordFailedAttempt(`login:${ip}`);
    if (isForm) redirect("/adminframe/login?error=invalid");
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  clearAttempts(`login:${ip}`);

  const token = signAdminSession(email.trim().toLowerCase());

  if (isForm) {
    // HTML form: set the cookie and redirect (303 so the browser GETs the dashboard).
    const res = NextResponse.redirect(new URL("/adminframe/dashboard", req.url), 303);
    res.cookies.set(ADMIN_COOKIE, token, sessionCookie());
    return res;
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, token, sessionCookie());
  return res;
}
