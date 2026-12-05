import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { z } from "zod";
import { campaignMedia, campaignSources, publicEvents, publicPages } from "./analytics-shared";

export const collectionInput = z.object({
  e: z.enum(publicEvents),
  p: z.enum(publicPages),
  r: z.string().max(250).optional(),
  u: z.object({ source: z.string().max(24).optional(), medium: z.string().max(24).optional(),
    campaign: z.string().max(200).optional() }).optional(),
  s: z.enum(["small", "medium", "large"]).optional(),
  f: z.string().max(200).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
  x: z.string().max(24).optional(),
}).superRefine((event, ctx) => {
  if (["film_open", "trailer_click", "watch_click", "review_start", "review_submit"].includes(event.e) && !event.f) {
    ctx.addIssue({ code: "custom", path: ["f"], message: "Film slug required" });
  }
  if ((event.e === "contact_submit" && event.p !== "/" && event.p !== "/contact") || (event.e === "filter_use" && event.p !== "/" && event.p !== "/films") ||
    (event.e === "about_view" && event.p !== "/") || (["apply_open", "apply_submit"].includes(event.e) && event.p !== "/contact")) ctx.addIssue({ code: "custom", path: ["p"], message: "Invalid event page" });
});

const botPattern = /bot\b|crawler|spider|scrapy|slurp|headless|facebookexternalhit|preview|lighthouse|puppeteer|playwright|curl\/|wget\/|python-requests/i;

export function ignoredAnalyticsRequest(headers: Headers) {
  return headers.get("dnt") === "1" || headers.get("sec-gpc") === "1" ||
    /prefetch|prerender/i.test((headers.get("purpose") ?? "") + " " + (headers.get("sec-purpose") ?? "")) ||
    !headers.get("user-agent") || botPattern.test(headers.get("user-agent")!);
}

export async function smallJson(request: Request) {
  if (!request.body || Number(request.headers.get("content-length")) > 1024) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 1024) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch { return null; }
}

function clientIp(headers: Headers) {
  // Configure the header trusted for this deployment. Unconfigured hosts still count page views.
  const header = process.env.ANALYTICS_IP_HEADER ||
    (process.env.VERCEL === "1" ? "x-vercel-forwarded-for" : undefined);
  if (!header) return null;
  const value = headers.get(header)?.split(",").at(-1)?.trim();
  return value && isIP(value) ? value : null;
}

const buckets = new Map<string, number>();
let interval = 0;

export function visitorFor(headers: Headers, secret: string, now = new Date()) {
  const date = now.toISOString().slice(0, 10);
  const dailyKey = createHmac("sha256", secret).update(date).digest();
  const ip = clientIp(headers);
  const agent = headers.get("user-agent")?.slice(0, 512) ?? "";
  const visitor = ip ? createHmac("sha256", dailyKey).update(JSON.stringify([ip, agent])).digest("hex") : null;
  const network = createHmac("sha256", dailyKey).update(ip || "unknown").digest("hex");
  const minute = Math.floor(now.getTime() / 60000);
  if (minute !== interval) { buckets.clear(); interval = minute; }
  const keys = [`network:${network}`, ...(visitor ? [`visitor:${visitor}`] : [])];
  for (const key of keys) {
    if ((buckets.get(key) ?? 0) >= (key.startsWith("visitor:") ? 60 : ip ? 240 : 1000)) return { limited: true, visitor };
  }
  if (buckets.size > 20000) return { limited: true, visitor };
  for (const key of keys) buckets.set(key, (buckets.get(key) ?? 0) + 1);
  return { limited: false, visitor };
}

const referrerGroups = [
  ["instagram", /(^|\.)instagram\.com$/], ["youtube", /(^|\.)(youtube\.com|youtu\.be)$/],
  ["whatsapp", /(^|\.)(whatsapp\.com|wa\.me)$/], ["google", /(^|\.)google\.(?:com|[a-z]{2}|co\.[a-z]{2})$/],
  ["facebook", /(^|\.)facebook\.com$/], ["x", /(^|\.)(x\.com|twitter\.com|t\.co)$/],
  ["linkedin", /(^|\.)linkedin\.com$/],
] as const;

export function sourceDomain(referrer: string | undefined, site: string) {
  if (!referrer || referrer === site) return "direct";
  try {
    const host = new URL("https://" + referrer).hostname;
    if (host === site || host.endsWith("." + site)) return "direct";
    const known = referrerGroups.find(([, pattern]) => pattern.test(host));
    if (known) return known[0];
    // Keep a source category, rather than arbitrary referrer URLs or subdomains.
    return "other sites";
  } catch { return "other sites"; }
}

export function audience(headers: Headers) {
  const ua = headers.get("user-agent") ?? "";
  const device = /ipad|tablet|android(?!.*mobile)/i.test(ua) ? "tablet" : /mobile|iphone/i.test(ua) ? "phone" : "desktop";
  const browser = /edg/i.test(ua) ? "Edge" : /firefox|fxios/i.test(ua) ? "Firefox" :
    /chrome|crios|chromium/i.test(ua) ? "Chrome" : /safari/i.test(ua) ? "Safari" : "Other";
  const os = /android/i.test(ua) ? "Android" : /iphone|ipad|ipod/i.test(ua) ? "iOS" :
    /windows/i.test(ua) ? "Windows" : /mac os/i.test(ua) ? "macOS" : /linux/i.test(ua) ? "Linux" : "Other";
  const header = process.env.ANALYTICS_COUNTRY_HEADER ||
    (process.env.VERCEL === "1" ? "x-vercel-ip-country" : undefined);
  const code = header ? headers.get(header)?.toUpperCase() : undefined;
  const country = code && /^[A-Z]{2}$/.test(code) && code !== "XX" ? code : null;
  return { device, browser, os, country };
}

export function eventDetails(event: z.infer<typeof collectionInput>) {
  const source = campaignSources.find((item) => item === event.u?.source?.toLowerCase()) ?? null;
  const medium = campaignMedia.find((item) => item === event.u?.medium?.toLowerCase()) ?? null;
  const allowed = event.e === "social_click" ? [...campaignSources, "other"] :
    event.e === "filter_use" ? ["status", "type", "genre", "year"] :
      ["apply_open", "apply_submit"].includes(event.e) ? ["crew", "team"] : [];
  return { source, medium, extra: allowed.find((item) => item === event.x) ?? null };
}
