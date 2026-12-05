import { analyticsPreference, analyticsPrivacySignal } from "@/lib/analytics-preference";
import type { PublicEvent } from "@/lib/analytics-shared";

let landing: { r?: string; u?: { source?: string; medium?: string; campaign?: string } } | undefined;

export function track(e: PublicEvent, f?: string, x?: string) {
  if (process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_VERCEL_ENV === "preview" || /^\/(?:adminframe)(?:\/|$)/.test(location.pathname) ||
    /^(localhost|127\.|\[::1\]$)/.test(location.hostname) ||
    analyticsPrivacySignal() || analyticsPreference() !== "allow") return false;

  if (!landing) {
    const query = new URLSearchParams(location.search);
    landing = {
      r: document.referrer ? new URL(document.referrer).hostname : undefined,
      u: {
        source: query.get("utm_source")?.slice(0, 24),
        medium: query.get("utm_medium")?.slice(0, 24),
        campaign: query.get("utm_campaign")?.slice(0, 200),
      },
    };
  }

  const width = screen.width;
  const body = new Blob([JSON.stringify({
    e, p: location.pathname.startsWith("/films/") ? "/films" : location.pathname, ...landing, s: width < 600 ? "small" : width < 1024 ? "medium" : "large", f, x,
  })], { type: "application/json" });

  try { if (navigator.sendBeacon?.("/api/collect", body)) return true; } catch {}
  void fetch("/api/collect", { method: "POST", body, keepalive: true }).catch(() => {});
  return true;
}
