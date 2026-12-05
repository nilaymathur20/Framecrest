import type { Counts, Metric } from "@/lib/analytics-report";

export const formatCount = new Intl.NumberFormat("en-IN");
export const formatRate = new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 1 });

export function AnalyticsStats({ entries, previous }: {
  entries: { name: string; metric: Metric; count: number }[]; previous: Counts | null;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {entries.map(({ name, metric, count }) => {
        const prior = previous?.[metric];
        return (
          <div key={metric} className="admin-panel stat-block grid gap-2 p-3">
            <span className="text-sm text-white/75">{name}</span>
            <strong className="break-words">{formatCount.format(count)}</strong>
            {prior !== undefined && <small className="text-white/75">
              {prior ? `${count >= prior ? "+" : ""}${formatRate.format((count - prior) / prior)} vs previous` :
                count ? "Up from zero" : "No change"}
            </small>}
          </div>
        );
      })}
    </div>
  );
}

export function AnalyticsChart({ title, points }: { title: string; points: { label: string; value: number }[] }) {
  const peak = Math.max(1, ...points.map((point) => point.value));
  const coords = points.map((point, index) => ({
    ...point,
    x: points.length > 1 ? 5 + index / (points.length - 1) * 310 : 160,
    y: 79 - point.value / peak * 69,
  }));
  return (
    <section className="admin-panel p-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm text-white/70">UTC · View chart data for exact counts</p>
      <svg viewBox="0 0 320 85" className="my-3 h-36 w-full" role="img" aria-label={title + " across the selected period"}>
        <path d="M5 79H315" stroke="#777" />
        <polyline fill="none" stroke="#ff3b30" strokeWidth="2" vectorEffect="non-scaling-stroke"
          points={coords.map(({ x, y }) => `${x},${y}`).join(" ")} />
        {coords.map(({ x, y, label, value }) => <circle key={label} cx={x} cy={y} r={points.length > 32 ? 1.7 : 3} fill="white">
          <title>{label} UTC · {formatCount.format(value)}</title>
        </circle>)}
      </svg>
      <details>
        <summary className="flex min-h-11 items-center text-sm">View chart data</summary>
        <table className="mt-1 w-full text-left text-sm">
          <thead><tr><th className="p-2">Date or time (UTC)</th><th className="p-2 text-right">Count</th></tr></thead>
          <tbody>{points.map(({ label, value }) => <tr key={label}><td className="p-2">{label}</td><td className="p-2 text-right">{formatCount.format(value)}</td></tr>)}</tbody>
        </table>
      </details>
    </section>
  );
}

export function AnalyticsList({ title, entries, empty = "No activity in this range." }: {
  title: string; entries: { label: string; count: number; href?: string }[]; empty?: string;
}) {
  return (
    <section className="admin-panel min-w-0 p-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {entries.length === 0 ? <p className="mt-3 text-sm text-white/70">{empty}</p> : (
        <ul className="mt-2 divide-y divide-white/25">
          {entries.map(({ label, count, href }, index) => (
            <li key={label + index} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
              {href ? <a className="flex min-h-11 items-center break-all underline" href={href}>{label}</a> : <span className="break-all">{label}</span>}
              <strong>{formatCount.format(count)}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
