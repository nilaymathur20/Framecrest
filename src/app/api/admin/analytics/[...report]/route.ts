import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/require-admin";
import { fail } from "@/lib/api";
import { db } from "@/lib/db";
import { analyticsRange, breakdown, dimensions, getReport, hourlySeries, metrics, previousSummary, realtime, series, summarize, today } from "@/lib/analytics-report";
import { filmPerformance, filmSorts } from "@/lib/analytics-films";

const options = z.object({
  dimension: z.enum(dimensions).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  metric: z.enum(metrics).default("visitors"),
  interval: z.enum(["day", "hour"]).optional(),
  view: z.enum(["overview", "films", "film"]).default("overview"),
  film: z.string().min(1).max(100).optional(),
  sort: z.enum(filmSorts).default("opens"),
});

function csvResponse(filename: string, records: (string | number)[][]) {
  const csv = records.map((row) => row.map((item) => {
    let value = String(item);
    if (typeof item === "string" && /^\s*[=+@-]/.test(value)) value = "'" + value;
    return '"' + value.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");
  return new Response(csv + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

const json = (data: object) => NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request, { params }: { params: Promise<{ report: string[] }> }) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const [action, detail, ...extra] = (await params).report;
  if (extra.length || (detail && action !== "films") ||
    !["summary", "timeseries", "breakdown", "films", "realtime", "export"].includes(action)) return fail("Report not found", 404);
  if (action === "realtime") return json({ active: await realtime(), windowMinutes: 5 });

  const query = Object.fromEntries(new URL(request.url).searchParams);
  const range = analyticsRange(query);
  const parsed = options.safeParse(query);
  if (!range || !parsed.success) return fail("Invalid analytics date range or report options", 400);
  const { dimension, limit, view, sort, metric, interval, film: selectedFilm } = parsed.data;
  const id = detail || (view === "film" || action !== "export" ? selectedFilm : undefined);
  if (id && !/^[a-z0-9_-]{1,100}$/i.test(id)) return fail("Invalid film ID", 400);
  if (action === "export" && view === "film" && !id) return fail("Choose a film to export", 400);

  const film = id ? await db.film.findUnique({ where: { id }, select: { id: true, slug: true, title: true } }) : null;
  if (id && !film) return fail("Film not found", 404);
  const rows = await getReport(range, id);

  if (action === "summary") {
    return json({ range, total: summarize(rows), previous: await previousSummary(range, id) });
  }
  if (action === "timeseries") {
    const useHours = interval === "hour" || (!interval && range.period === "today");
    if (useHours && (range.days !== 1 || range.to !== today())) return fail("Hourly reporting is available for today", 400);
    const points = useHours ? await hourlySeries(range.to, id) : series(range, rows);
    return json({ range, metric, interval: useHours ? "hour" : "day", points: points.map((point) => ({ label: point.label, value: point[metric] })) });
  }
  if (action === "breakdown") return dimension ? json({ range, dimension, rows: breakdown(rows, dimension).slice(0, limit) }) : fail("Choose a breakdown dimension", 400);
  if (action === "films" && film) return json({
    range, film, total: summarize(rows), previous: await previousSummary(range, id),
    series: range.period === "today" ? await hourlySeries(range.to, id) : series(range, rows),
    breakdowns: Object.fromEntries(["referrer", "country", "device"].map((key) => [key, breakdown(rows, key as typeof dimensions[number]).slice(0, limit)])),
  });
  if (action === "films") return json({ range, films: await filmPerformance(rows, sort) });

  const filename = `framecrest-${view}-${range.from}-${range.to}.csv`;
  if (view === "films") {
    const films = await filmPerformance(rows, sort);
    return csvResponse(filename, [
      ["Film", "Card opens", "Trailer clicks", "Trailer clicks per open", "Watch clicks"],
      ...films.map((film) => [film.title, film.opens, film.trailers, film.opens ? Number((film.trailers / film.opens).toFixed(4)) : "", film.watches]),
    ]);
  }
  const [previous, daily] = await Promise.all([
    previousSummary(range, id),
    range.period === "today" ? hourlySeries(range.to, id) : Promise.resolve(series(range, rows)),
  ]);
  const total = summarize(rows);
  const sections: (string | number)[][] = [
    ["Section", "Label", ...metrics],
    ["Total", film?.title ?? "All public traffic", ...metrics.map((key) => total[key])],
    ...(previous ? [["Previous", "Previous range", ...metrics.map((key) => previous[key])]] : []),
    ...daily.map(({ label, ...point }) => ["Trend", label, ...metrics.map((key) => point[key])]),
  ];
  const reportDimensions = film
    ? ["referrer", "country", "device"] as const
    : ["page", "referrer", "country", "device", "browser", "os", "screen", "campaign", "event", "filter", "social", "application"] as const;
  if (!film) {
    for (const row of (await filmPerformance(rows)).filter((entry) => entry.opens > 0).slice(0, 5)) {
      sections.push(["film", row.title, ...metrics.map((key) => row[key])]);
    }
  }
  for (const dimension of reportDimensions) {
    const key = film ? "opens" : ["event", "filter", "social", "application"].includes(dimension) ? "events" : "views";
    for (const entry of breakdown(rows, dimension).filter((row) => row[key] > 0).sort((a, b) => b[key] - a[key]).slice(0, 10)) {
      sections.push([dimension, entry.key, ...metrics.map((metric) => entry[metric])]);
    }
  }
  return csvResponse(filename, sections);
}
