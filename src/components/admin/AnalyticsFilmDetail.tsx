import Link from "next/link";
import { breakdown, getReport, hourlySeries, previousSummary, series, summarize, type AnalyticsRange } from "@/lib/analytics-report";
import { AnalyticsChart, AnalyticsList, AnalyticsStats } from "./AnalyticsDisplay";

export async function AnalyticsFilmDetail({ film, range, query }: {
  film: { id: string; title: string };
  range: AnalyticsRange;
  query: URLSearchParams;
}) {
  const { id } = film;
  const base = new URLSearchParams(query);
  base.delete("film");
  const download = new URLSearchParams(query);
  download.set("view", "film");
  download.set("film", id);
  const [rows, previous, hours] = await Promise.all([
    getReport(range, id), previousSummary(range, id),
    range.period === "today" ? hourlySeries(range.to, id) : Promise.resolve(null),
  ]);
  const total = summarize(rows);

  return (
    <section id="film-detail" className="mt-6 scroll-mt-20 space-y-3" aria-labelledby="film-detail-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="film-detail-title" className="break-words text-xl font-semibold">{film.title}</h2>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/admin/analytics/export?${download}`} className="brut-toggle">Export this film CSV</a>
          <Link href={`/adminframe/analytics?${base}#film-performance`} className="brut-toggle">Close film details</Link>
        </div>
      </div>
      <AnalyticsStats previous={previous} entries={[
        { name: "Card opens", metric: "opens", count: total.opens },
        { name: "Trailer clicks", metric: "trailers", count: total.trailers },
        { name: "Watch clicks", metric: "watches", count: total.watches },
      ]} />
      <div className="mt-4">
        {total.events ? <AnalyticsChart title="Film opens" points={(hours ?? series(range, rows)).map(({ label, opens }) => ({ label, value: opens }))} /> :
          <p className="admin-panel p-4">No interactions with this film in the selected range.</p>}
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {(["referrer", "country", "device"] as const).map((dimension) => <AnalyticsList key={dimension} title={dimension[0].toUpperCase() + dimension.slice(1) + " · Opens"}
          entries={breakdown(rows, dimension).filter((row) => row.opens > 0).sort((a, b) => b.opens - a.opens).slice(0, 10).map((row) => ({ label: row.key, count: row.opens }))} />)}
      </div>
    </section>
  );
}
