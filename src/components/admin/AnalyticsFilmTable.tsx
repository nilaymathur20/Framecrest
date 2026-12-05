import Link from "next/link";
import { series, type AnalyticsRange, type ReportRow } from "@/lib/analytics-report";
import type { filmPerformance, filmSorts } from "@/lib/analytics-films";
import { formatCount, formatRate } from "./AnalyticsDisplay";

export function AnalyticsFilmTable({ films, range, rows, query, sort, selectedFilm }: {
  films: Awaited<ReturnType<typeof filmPerformance>>;
  range: AnalyticsRange;
  rows: ReportRow[];
  query: URLSearchParams;
  sort: typeof filmSorts[number];
  selectedFilm?: string;
}) {
  const exportQuery = new URLSearchParams(query);
  exportQuery.set("view", "films");
  exportQuery.delete("film");
  return (
    <section id="film-performance" className="mt-6 scroll-mt-20 space-y-3" aria-labelledby="film-performance-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="film-performance-title" className="text-xl font-semibold">Film performance</h2>
        <a href={`/api/admin/analytics/export?${exportQuery}`} className="brut-toggle">Export film table CSV</a>
      </div>
      {!films.length ? <p className="admin-panel p-4">Add a film to see its stats here.</p> : (
        <div className="admin-panel overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead><tr>
              {([["title", "Film"], ["opens", "Card opens"], ["trailers", "Trailer clicks"], ["watches", "Watch clicks"]] as const).map(([key, name]) => (
                <th key={key} aria-sort={sort === key ? key === "title" ? "ascending" : "descending" : undefined}>
                  <Link className="flex min-h-11 items-center px-3" href={`/adminframe/analytics?${new URLSearchParams({ ...Object.fromEntries(query), sort: key })}#film-performance`}>
                    {name}{sort === key ? key === "title" ? " ↑" : " ↓" : ""}
                  </Link>
                </th>
              ))}
              <th className="p-3">Open trend</th>
            </tr></thead>
            <tbody>{films.map((film) => {
              const counts = series(range, rows, film.id);
              const peak = Math.max(1, ...counts.map((point) => point.opens));
              const points = counts.map(({ opens }, i) => `${i / Math.max(1, counts.length - 1) * 94},${22 - opens / peak * 20}`).join(" ");
              return <tr key={film.id}>
                <td className="px-3"><Link className="flex min-h-14 items-center gap-3 underline" aria-current={selectedFilm === film.id ? "true" : undefined} href={`/adminframe/analytics?${new URLSearchParams({ ...Object.fromEntries(query), film: film.id })}#film-detail`}>
                  {film.thumbnail1 && <img alt="" src={film.thumbnail1} loading="lazy" className="aspect-video w-14 object-cover" />}{film.title}
                </Link></td>
                <td className="p-3">{formatCount.format(film.opens)}</td>
                <td className="p-3">{formatCount.format(film.trailers)} <span className="block text-xs text-white/65">{film.opens ? formatRate.format(film.trailers / film.opens) + " per open" : "—"}</span></td>
                <td className="p-3">{formatCount.format(film.watches)}</td>
                <td className="p-3"><svg viewBox="0 0 96 24" className="w-16" aria-hidden="true">
                  <polyline points={points} fill="none" stroke="#ff3b30" strokeWidth="2" />
                </svg></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
