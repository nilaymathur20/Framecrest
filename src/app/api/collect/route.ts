import { NextRequest } from "next/server";
import { analyticsSite } from "@/lib/analytics-config";
import { analyticsCookie } from "@/lib/analytics-preference";
import { db } from "@/lib/db";
import { ADMIN_COOKIE, verifySessionToken } from "@/lib/auth";
import { audience, collectionInput, eventDetails, ignoredAnalyticsRequest, smallJson, sourceDomain, visitorFor } from "@/lib/collect-analytics";

const empty = (status = 204) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest) {
  const config = analyticsSite();
  if (!config) return empty();
  const { site, secret } = config;
  const host = request.headers.get("host")?.toLowerCase();
  if (host !== site.host.toLowerCase() || request.headers.get("origin") !== site.origin) return empty(403);
  if (ignoredAnalyticsRequest(request.headers) || request.cookies.get(analyticsCookie)?.value !== "allow") return empty();
  const session = request.cookies.get(ADMIN_COOKIE)?.value;
  if (session && verifySessionToken(session)) return empty();
  if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) return empty(415);

  const visitor = visitorFor(request.headers, secret);
  if (visitor.limited) return empty(429);
  const parsed = collectionInput.safeParse(await smallJson(request));
  if (!parsed.success) return empty(400);

  try {
    const event = parsed.data;
    const isFilmEvent = ["film_open", "trailer_click", "watch_click", "review_start", "review_submit"].includes(event.e);
    const wantFilm = isFilmEvent ? event.f : null;
    const wantCampaign = event.u?.campaign;
    const slugs = [wantFilm, wantCampaign].filter((slug): slug is string => Boolean(slug));
    const films = slugs.length ? await db.film.findMany({ where: { slug: { in: slugs }, published: true }, select: { id: true, slug: true } }) : [];
    const film = films.find((entry) => entry.slug === wantFilm) ?? null;
    if (isFilmEvent && !film) return empty();
    const campaign = films.find((entry) => entry.slug === wantCampaign)?.slug ?? null;
    const { source, medium, extra } = eventDetails(event);
    const { device, browser, os, country } = audience(request.headers);
    const referrer = sourceDomain(event.r, site.hostname);
    await db.$executeRaw`
      INSERT INTO "AnalyticsEvent" ("type", "path", "filmSlug", "filmId", "visitor", "referrer", "utmSource", "utmMedium", "utmCampaign", "country", "device", "browser", "os", "screen", "extra")
      VALUES (${event.e}, ${event.p}, ${film?.slug ?? null}, ${film?.id ?? null}, ${visitor.visitor}, ${referrer}, ${source}, ${medium}, ${campaign}, ${country}, ${device}, ${browser}, ${os}, ${event.s ?? null}, ${extra})
    `;
  } catch (error) {
    console.error("Analytics event write failed", error instanceof Error ? error.name : "Unknown error");
  }
  return empty();
}
