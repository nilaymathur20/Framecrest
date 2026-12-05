import { createHmac } from "node:crypto";
import { isIP } from "node:net";

const rate = new Map<string, { start: number; count: number }>();
let lastSweep = 0;

export function hiringOrigin(request: Request) {
  const expected = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  const origin = request.headers.get("origin");
  return Boolean(origin && (origin === expected || origin === new URL(request.url).origin));
}

export function hiringRate(request: Request, operation: "submit" | "upload" | "contact") {
  const trusted = process.env.HIRING_IP_HEADER || (process.env.VERCEL === "1" ? "x-vercel-forwarded-for" : undefined);
  const address = trusted ? request.headers.get(trusted)?.split(",").at(-1)?.trim() : null;
  const ip = address && isIP(address) ? address : null;
  const now = Date.now();
  const span = 3600000;
  if (now - lastSweep >= span) {
    lastSweep = now;
    for (const [key, value] of rate) if (now - value.start >= span) rate.delete(key);
  }
  const key = createHmac("sha256", process.env.JWT_SECRET ?? "local-hiring-rate").update(operation + ":" + (ip ?? "shared")).digest("hex");
  const limit = operation === "submit" ? ip ? 3 : 30 : operation === "contact" ? ip ? 8 : 60 : ip ? 16 : 120;
  const previous = rate.get(key);
  if (!previous || now - previous.start >= span) {
    if (rate.size >= 20000) return false;
    rate.set(key, { start: now, count: 1 });
    return true;
  }
  if (previous.count >= limit) return false;
  previous.count++;
  return true;
}

export async function hiringJson(request: Request, max = 24_000) {
  if (!request.body || Number(request.headers.get("content-length")) > max) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if ((size += value.length) > max) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch { return null; }
}

export async function verifyTurnstile(token: string | undefined, uuid: string, action: "hiring" | "contact" = "hiring") {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return process.env.NODE_ENV === "development";
  if (!token) return false;
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", signal: AbortSignal.timeout(5000),
      body: new URLSearchParams({ secret, response: token, idempotency_key: uuid }),
    });
    const proof = await response.json() as { success?: boolean; hostname?: string; action?: string };
    const hostname = process.env.NEXT_PUBLIC_SITE_URL ? new URL(process.env.NEXT_PUBLIC_SITE_URL).hostname : null;
    return proof.success === true && proof.action === action && (!hostname || hostname === proof.hostname);
  } catch { return false; }
}
