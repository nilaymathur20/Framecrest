import { NextResponse } from "next/server";

type Attempt = { count: number; firstAt: number; lockedUntil: number };

const attempts = new Map<string, Attempt>();

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15-minute rolling window
const LOCKOUT_MS = 15 * 60 * 1000; // lockout duration after too many failures

/**
 * Simple per-IP failure counter for the login endpoint.
 *
 * This is in-memory: fine for a single Node process (VPS, single-instance Vercel
 * function). On a serverless platform with many warm instances or a multi-region
 * deployment it would need to move to the DB/Redis to be effective.
 */
export function isRateLimited(key: string): { limited: boolean; retryAfter: number } {
  const now = Date.now();
  const rec = attempts.get(key);

  if (!rec) return { limited: false, retryAfter: 0 };
  if (rec.lockedUntil > now) {
    return { limited: true, retryAfter: Math.ceil((rec.lockedUntil - now) / 1000) };
  }
  if (now - rec.firstAt > WINDOW_MS) {
    // Window rolled over and no lockout — reset.
    attempts.delete(key);
    return { limited: false, retryAfter: 0 };
  }
  return { limited: false, retryAfter: 0 };
}

export function recordFailedAttempt(key: string): void {
  const now = Date.now();
  let rec = attempts.get(key);
  if (!rec || now - rec.firstAt > WINDOW_MS) {
    rec = { count: 0, firstAt: now, lockedUntil: 0 };
    attempts.set(key, rec);
  }
  rec.count += 1;
  if (rec.count >= MAX_ATTEMPTS) {
    rec.lockedUntil = now + LOCKOUT_MS;
    rec.count = 0;
    rec.firstAt = now;
  }
}

export function clearAttempts(key: string): void {
  attempts.delete(key);
}

/** Resolve a client IP from common forwarding headers. */
export function clientIp(req: Request): string {
  const headers = new Headers(req.headers);
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const real = headers.get("x-real-ip");
  if (real) return real.trim();
  return "unknown";
}

/**
 * Returns a 429 response when the key is rate limited, otherwise null.
 * Usage: `const blocked = rateLimitGuard(key); if (blocked) return blocked;`
 */
export function rateLimitGuard(
  key: string
): NextResponse | null {
  const { limited, retryAfter } = isRateLimited(key);
  if (!limited) return null;
  return NextResponse.json(
    { error: "Too many attempts. Please try again later." },
    {
      status: 429,
      headers: { "Retry-After": String(retryAfter) },
    }
  );
}