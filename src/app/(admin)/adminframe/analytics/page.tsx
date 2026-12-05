import { after } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/admin-page-guard";
import { analyticsRange, breakdown, getReport, hourlySeries, previousSummary, realtime, rollupAnalytics, series, summarize, today, type Dimension } from "@/lib/analytics-report";
import { filmPerformance, filmSorts } from "@/lib/analytics-films";
import { AnalyticsRangeBar, analyticsQuery } from "@/components/admin/AnalyticsRangeBar";
import { AnalyticsChart, AnalyticsList, AnalyticsStats, formatCount, formatRate } from "@/components/admin/AnalyticsDisplay";
import { AnalyticsRealtime } from "@/components/admin/AnalyticsRealtime";
import { AnalyticsFilmTable } from "@/components/admin/AnalyticsFilmTable";
import { AnalyticsFilmDetail } from "@/components/admin/AnalyticsFilmDetail";
import { AnalyticsCampaign } from "@/components/admin/AnalyticsCampaign";

export const metadata: Metadata = { title: "Site analytics" };
export const instant = false;
export const maxDuration = 45;

let attemptedDay = "";

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const params = await searchParams;
  const requested = analyticsRange(params);
  const sort = z.enum(filmSorts).catch("opens").parse(params.sort);
  const filmId = typeof params.film === "string" ? params.film : undefined;
  const range = requested ?? analyticsRange({ period: "30d" })!;
  const date = today();

  if (attemptedDay !== date) {
    attemptedDay = date;
    after(async () => {
      try { await rollupAnalytics(); }
      catch (error) {
        attemptedDay = "";
        console.error("Analytics rollup failed", error instanceof Error ? error.name : "Unknown error");
      }
    });
  }

  const [rows, previous, active, hours] = await Promise.all([
    getReport(range), previousSummary(range), realtime(),
    range.period === "today" ? hourlySeries(date) : Promise.resolve(null),
  ]);
  const films = await filmPerformance(rows, sort);
  const selectedFilm = filmId ? films.find((film) => film.id === filmId) : undefined;
  const topFilms = films.filter((film) => film.opens > 0).sort((a, b) => b.opens - a.opens).slice(0, 5);
  const totals = summarize(rows);
  const query = analyticsQuery(range);
  query.set("sort", sort);
  if (selectedFilm) query.set("film", selectedFilm.id);
  const groups = [
    ["Top pages", "page"], ["Referrers", "referrer"], ["Countries", "country"],
    ["Devices", "device"], ["Browsers", "browser"], ["Operating systems", "os"],
    ["Screen sizes", "screen"], ["Campaigns", "campaign"],
    ["Interactions", "event"], ["Catalogue filters", "filter"], ["Social links", "social"], ["Hiring applications", "application"],
  ] as const satisfies readonly (readonly [string, Dimension])[];
  const trend = hours ?? series(range, rows);
  const distinctRate = (count: number, base: number) => base ? formatRate.format(count / base) : "—";

  return (
    <section className="mx-auto max-w-6xl">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Site analytics</h1>
          <p className="mt-1 text-sm text-white/75">{range.from} – {range.to} · UTC</p>
        </div>
        <a href="#film-performance" className="brut-toggle">Jump to film performance</a>
      </header>
      {!requested && <p role="status" className="mt-3 text-sm">Choose a valid range of up to 366 days. Showing the last 30 days.</p>}
      <AnalyticsRangeBar range={range} filmId={selectedFilm?.id} sort={sort} />
      <AnalyticsStats previous={previous} entries={[
        { name: "Daily unique estimates", metric: "visitors", count: totals.visitors },
        { name: "Page views", metric: "views", count: totals.views },
        { name: "Film opens", metric: "opens", count: totals.opens },
        { name: "Trailer clicks", metric: "trailers", count: totals.trailers },
        { name: "Messages sent", metric: "contacts", count: totals.contacts },
      ]} />
      <div className="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
        {totals.views || totals.events ? <AnalyticsChart title={hours ? "Visitor estimates by hour" : "Daily unique visitor estimates"}
          points={trend.map(({ label, visitors }) => ({ label, value: visitors }))} /> :
          <p className="admin-panel p-4">No activity in this range. Numbers appear after the first recorded visits.</p>}
        <AnalyticsRealtime initial={active} refreshReport={range.to === date} />
      </div>
      <dl className="admin-panel mt-4 grid grid-cols-2 gap-3 p-4 text-sm sm:grid-cols-4">
        <div><dt>Estimated visits</dt><dd>{formatCount.format(totals.visits)}</dd></div>
        <div><dt>Film opens per visitor</dt><dd>{distinctRate(totals.opens, totals.visitors)}</dd></div>
        <div><dt>Trailer clicks per open</dt><dd>{distinctRate(totals.trailers, totals.opens)}</dd></div>
        <div><dt>Messages per visitor</dt><dd>{distinctRate(totals.contacts, totals.visitors)}</dd></div>
      </dl>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AnalyticsList title="Top films · Opens" entries={topFilms.map((film) => ({
          label: film.title, count: film.opens, href: `/adminframe/analytics?${new URLSearchParams({ ...Object.fromEntries(query), film: film.id })}#film-detail`,
        }))} />
        {groups.map(([label, dimension]) => {
          const interaction = ["event", "filter", "social", "application"].includes(dimension);
          return <AnalyticsList key={dimension} title={`${label} · ${interaction ? "Events" : "Views"}`}
            entries={breakdown(rows, dimension).map((row) => ({
              label: row.key.replaceAll("_", " "), count: interaction ? row.events : row.views,
            })).filter((entry) => entry.count > 0).sort((a, b) => b.count - a.count).slice(0, 10)} />;
        })}
      </div>
      <AnalyticsFilmTable films={films} range={range} rows={rows} query={query} sort={sort} selectedFilm={selectedFilm?.id} />
      {selectedFilm ? (
        <Suspense key={selectedFilm.id} fallback={<p id="film-detail" role="status" className="admin-panel mt-4 p-4">Loading film details…</p>}>
          <AnalyticsFilmDetail film={selectedFilm} range={range} query={query} />
        </Suspense>
      ) : filmId && <p id="film-detail" role="status" className="admin-panel mt-4 p-4">Film not found.</p>}
      <section className="admin-panel mt-4 p-4">
        <h2 className="mb-3 text-lg font-semibold">Campaign link</h2>
        <AnalyticsCampaign films={films.filter((film) => film.published)} origin={process.env.NEXT_PUBLIC_SITE_URL ?? "https://framecreststudios.com"} />
      </section>
      <details className="admin-panel mt-4 p-4 text-sm">
        <summary className="flex min-h-11 items-center font-semibold">How these numbers are counted</summary>
        <p>Visitors are estimates based on a daily key where the host supplies a visitor network address. Multi-day totals sum daily uniques and can count the same person on different days. A new visit starts after 30 minutes of inactivity or at the UTC day boundary.</p>
        <p className="mt-2">Percentages compare event counts and can exceed 100% when people repeat an action. Trailer and watch numbers count clicks. Earlier opt-in totals are excluded because they used a different collection method.</p>
      </details>
    </section>
  );
}
