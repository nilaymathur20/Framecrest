import Link from "next/link";
import type { AnalyticsRange } from "@/lib/analytics-report";

export function analyticsQuery(range: AnalyticsRange) {
  const query = new URLSearchParams({ period: range.period });
  if (range.period === "custom") {
    query.set("from", range.from);
    query.set("to", range.to);
  }
  if (range.compare) query.set("compare", "1");
  return query;
}

export function AnalyticsRangeBar({ range, filmId, sort }: {
  range: AnalyticsRange; filmId?: string; sort: string;
}) {
  const path = "/adminframe/analytics";
  const base = analyticsQuery(range);
  base.set("sort", sort);
  if (filmId) base.set("film", filmId);
  const exportQuery = analyticsQuery(range);
  exportQuery.set("view", "overview");
  return (
    <div className="my-5 flex flex-wrap items-start gap-3">
      <nav aria-label="Analytics date range" className="flex flex-wrap gap-2">
        {([["today", "Today"], ["7d", "7 days"], ["30d", "30 days"], ["90d", "90 days"]] as const).map(([period, label]) => {
          const query = new URLSearchParams(base);
          query.delete("from");
          query.delete("to");
          query.set("period", period);
          return <Link key={period} href={`${path}?${query}`} aria-current={range.period === period ? "page" : undefined} className="brut-toggle">{label}</Link>;
        })}
      </nav>
      <details open={range.period === "custom" || undefined}>
        <summary className="brut-toggle">Custom range</summary>
        <form action={path} className="mt-2 flex flex-wrap items-end gap-2">
          <input type="hidden" name="period" value="custom" />
          <input type="hidden" name="sort" value={sort} />
          {filmId && <input type="hidden" name="film" value={filmId} />}
          {range.compare && <input type="hidden" name="compare" value="1" />}
          <label className="grid gap-1 text-sm">From<input className="admin-input" type="date" name="from" required defaultValue={range.from} /></label>
          <label className="grid gap-1 text-sm">To<input className="admin-input" type="date" name="to" required defaultValue={range.to} /></label>
          <button type="submit" className="brut-toggle">Apply</button>
        </form>
      </details>
      <Link href={`${path}?${new URLSearchParams({ ...Object.fromEntries(base), compare: range.compare ? "0" : "1" })}`}
          className="brut-toggle">{range.compare ? "Hide comparison" : "Compare previous period"}</Link>
      <a href={`/api/admin/analytics/export?${exportQuery}`} className="brut-toggle">Export overview CSV</a>
    </div>
  );
}
