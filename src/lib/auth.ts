import { cookies } from "next/headers";
import jwt from "jsonwebtoken";

export const ADMIN_COOKIE = "fr_admin";
// 12-hour sessions for the studio manager. Raise if you prefer longer idle grace.
export function sessionSeconds() {
  const days = Number(process.env.SESSION_DAYS ?? 7);
  return Math.floor((Number.isFinite(days) && days > 0 && days <= 90 ? days : 7) * 86400);
}

export function sessionCookie(maxAge = sessionSeconds()) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/", maxAge };
}

function getSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    // Fail loudly rather than silently signing tokens with a weak/empty secret.
    throw new Error(
      "JWT_SECRET is missing or too short (min 32 chars). Set it in .env before starting the server."
    );
  }
  return secret;
}

export type AdminPayload = {
  email: string;
  iat: number;
  exp: number;
};

/** Sign an admin session token. */
export function signAdminSession(email: string): string {
  return jwt.sign({ email }, getSecret(), {
    algorithm: "HS256",
    expiresIn: sessionSeconds(),
  });
}

/**
 * Verify the httpOnly session cookie.
 * Returns the payload only for a valid, unexpired token.
 * Never throws on a bad token — callers treat a null as "not logged in".
 */
export async function getAdminSession(): Promise<AdminPayload | null> {
  const jar = await cookies();
  const token = jar.get(ADMIN_COOKIE)?.value;
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, getSecret(), { algorithms: ["HS256"] });
    if (typeof decoded === "string" || !decoded.email) return null;
    return decoded as AdminPayload;
  } catch {
    return null;
  }
}

/** Cheap synchronous check for use in middleware (verifies signature/expiry only). */
export function verifySessionToken(token: string): AdminPayload | null {
  try {
    const decoded = jwt.verify(token, getSecret(), { algorithms: ["HS256"] });
    if (typeof decoded === "string" || !decoded.email) return null;
    return decoded as AdminPayload;
  } catch {
    return null;
  }
}

/** Constant-ish-time compare for session-cookie presence checks. */
export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const va = enc.encode(a);
  const vb = enc.encode(b);
  if (va.length !== vb.length) return false;
  let diff = 0;
  for (let i = 0; i < va.length; i++) diff |= va[i] ^ vb[i];
  return diff === 0;
}