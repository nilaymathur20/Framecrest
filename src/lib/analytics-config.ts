import "server-only";

export function analyticsSite() {
  const secret = process.env.ANALYTICS_SECRET;
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (process.env.NODE_ENV !== "production" || process.env.VERCEL_ENV === "preview" ||
    process.env.ANALYTICS_ENABLED === "0" || !secret || secret.length < 32 || !configured) return null;
  let site: URL;
  try { site = new URL(configured); } catch { return null; }
  if (site?.protocol !== "https:" || /^(localhost|127\.|\[::1\]$)/i.test(site.hostname)) return null;
  return { site, secret };
}
