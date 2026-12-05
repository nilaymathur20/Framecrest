import { Prisma } from "@prisma/client";
import { db } from "./db";
import { z } from "zod";

const dayMs = 86400000;
export const day = (date: Date) => date.toISOString().slice(0, 10);
export const shiftDay = (date: string, offset: number) => day(new Date(Date.parse(date) + offset * dayMs));
export const today = () => day(new Date());

const dateInput = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const time = Date.parse(value);
  return Number.isFinite(time) && day(new Date(time)) === value;
}, "Use a valid date");

export const periods = ["today", "7d", "30d", "90d", "custom"] as const;
const rangeQuery = z.object({
  period: z.enum(periods).optional(),
  from: dateInput.optional(),
  to: dateInput.optional(),
  compare: z.enum(["0", "1", "true", "false"]).optional(),
});

export function analyticsRange(query: unknown) {
  const result = rangeQuery.safeParse(query);
  if (!result.success) return null;
  const { period = result.data.from || result.data.to ? "custom" : "30d", compare } = result.data;
  const to = period === "custom" ? result.data.to : today();
  const from = period === "custom" ? result.data.from : shiftDay(to!, period === "today" ? 0 : -parseInt(period, 10) + 1);
  if (!from || !to || from > to || to > today()) return null;
  const days = (Date.parse(to) - Date.parse(from)) / dayMs + 1;
  if (days > 366) return null;
  return { from, to, days, period, compare: compare === "1" || compare === "true" };
}

export type AnalyticsRange = NonNullable<ReturnType<typeof analyticsRange>>;
export const metrics = ["visitors", "views", "visits", "opens", "trailers", "watches", "contacts", "events"] as const;
export type Metric = typeof metrics[number];
export const dimensions = ["page", "referrer", "country", "device", "browser", "os", "screen", "film", "event", "campaign", "filter", "social", "application"] as const;
export type Dimension = typeof dimensions[number];
export type Counts = Record<Metric, number>;
export type ReportRow = Counts & { date: string; dimension: string; key: string; filmId: string };

export const emptyCounts = (): Counts => ({ views: 0, visitors: 0, visits: 0, opens: 0, trailers: 0, watches: 0, contacts: 0, events: 0 });

export function sumCounts(rows: Counts[]) {
  const counts = emptyCounts();
  for (const row of rows) for (const metric of metrics) counts[metric] += row[metric];
  return counts;
}

function rawCounts(start: string, end: string) {
  return Prisma.sql`
    WITH unrolled AS (
      SELECT e.*, (e."createdAt" AT TIME ZONE 'UTC')::date AS date
      FROM "AnalyticsEvent" e
      WHERE e."createdAt" >= ${start}::date::timestamp AT TIME ZONE 'UTC'
        AND e."createdAt" < ${end}::date::timestamp AT TIME ZONE 'UTC'
        AND NOT EXISTS (
          SELECT 1 FROM "AnalyticsRollupDay" d WHERE d.date = (e."createdAt" AT TIME ZONE 'UTC')::date
        )
    ), intervals AS (
      SELECT *, lag("createdAt") OVER (PARTITION BY date, visitor ORDER BY "createdAt", id) AS prior
      FROM unrolled
    ), buckets AS (
      SELECT intervals.*, scope."scopeId", bucket.dimension, bucket.key
      FROM intervals
      CROSS JOIN LATERAL (VALUES (''), (intervals."filmId")) AS scope("scopeId")
      CROSS JOIN LATERAL (VALUES
        ('total', ''),
        ('page', path),
        ('referrer', referrer),
        ('country', COALESCE(country, 'Unknown')),
        ('device', device),
        ('browser', browser),
        ('os', os),
        ('screen', screen),
        ('film', CASE WHEN "scopeId" = '' THEN "filmId" END),
        ('event', type),
        ('campaign', CASE WHEN "utmCampaign" IS NOT NULL THEN concat_ws(' / ', "utmCampaign", "utmSource", "utmMedium") END),
        ('filter', CASE WHEN type = 'filter_use' THEN extra END),
        ('social', CASE WHEN type = 'social_click' THEN extra END),
        ('application', CASE WHEN type IN ('apply_open', 'apply_submit') AND extra IS NOT NULL THEN type || ' / ' || extra END)
      ) AS bucket(dimension, key)
      WHERE scope."scopeId" IS NOT NULL AND bucket.key IS NOT NULL
    )
    SELECT date, dimension, key, "scopeId" AS "filmId",
      count(*) FILTER (WHERE type = 'pageview')::integer AS views,
      count(DISTINCT visitor)::integer AS visitors,
      count(*) FILTER (WHERE visitor IS NOT NULL AND (prior IS NULL OR "createdAt" - prior >= interval '30 minutes'))::integer AS visits,
      count(*) FILTER (WHERE type = 'film_open')::integer AS opens,
      count(*) FILTER (WHERE type = 'trailer_click')::integer AS trailers,
      count(*) FILTER (WHERE type = 'watch_click')::integer AS watches,
      count(*) FILTER (WHERE type = 'contact_submit')::integer AS contacts,
      count(*) FILTER (WHERE type <> 'pageview')::integer AS events
    FROM buckets GROUP BY date, dimension, key, "scopeId"
  `;
}

type RawRow = Omit<ReportRow, "date"> & { date: Date };

export async function getReport(range: AnalyticsRange, filmId = "") {
  const next = shiftDay(range.to, 1);
  const rows = await db.$queryRaw<RawRow[]>`
    WITH live AS (${rawCounts(range.from, next)}), combined AS (
      SELECT date, dimension, key, "filmId", views, visitors, visits, opens, trailers, watches, contacts, events
      FROM "AnalyticsDaily"
      WHERE date >= ${range.from}::date AND date < ${next}::date AND "filmId" = ${filmId}
      UNION ALL
      SELECT * FROM live WHERE "filmId" = ${filmId}
    )
    SELECT * FROM combined ORDER BY date, dimension, key
  `;
  return rows.map((row) => ({ ...row, date: day(row.date) }));
}

export function summarize(rows: ReportRow[]) {
  return sumCounts(rows.filter((row) => row.dimension === "total"));
}

export async function previousSummary(range: AnalyticsRange, filmId = "") {
  if (!range.compare) return null;
  const previous = { ...range, from: shiftDay(range.from, -range.days), to: shiftDay(range.from, -1) };
  return summarize(await getReport(previous, filmId));
}

export function breakdown(rows: ReportRow[], dimension: Dimension) {
  const groups = new Map<string, ReportRow[]>();
  for (const row of rows) {
    if (row.dimension !== dimension) continue;
    const group = groups.get(row.key);
    if (group) group.push(row); else groups.set(row.key, [row]);
  }
  return [...groups].map(([key, records]) => ({ key, ...sumCounts(records) })).sort((a, b) =>
    dimension === "film" ? b.opens - a.opens || b.trailers - a.trailers || b.watches - a.watches :
    b.views - a.views || b.events - a.events || b.visitors - a.visitors);
}

export function series(range: AnalyticsRange, rows: ReportRow[], filmId?: string) {
  const counts = new Map(rows.filter((row) => filmId ? row.dimension === "film" && row.key === filmId : row.dimension === "total")
    .map((row) => [row.date, row]));
  return Array.from({ length: range.days }, (_, i) => {
    const label = shiftDay(range.from, i);
    return { label, ...emptyCounts(), ...counts.get(label) };
  });
}

export async function hourlySeries(date: string, filmId = "") {
  const next = shiftDay(date, 1);
  const rows = await db.$queryRaw<(Counts & { hour: number })[]>`
    WITH events AS (
      SELECT type, visitor, "createdAt",
        lag("createdAt") OVER (PARTITION BY visitor ORDER BY "createdAt", id) AS prior
      FROM "AnalyticsEvent"
      WHERE "createdAt" >= ${date}::date::timestamp AT TIME ZONE 'UTC'
        AND "createdAt" < ${next}::date::timestamp AT TIME ZONE 'UTC'
        AND (${filmId} = '' OR "filmId" = ${filmId})
    )
    SELECT extract(hour FROM "createdAt" AT TIME ZONE 'UTC')::int AS hour,
      count(*) FILTER (WHERE type = 'pageview')::integer AS views,
      count(DISTINCT visitor)::integer AS visitors,
      count(*) FILTER (WHERE visitor IS NOT NULL AND (prior IS NULL OR "createdAt" - prior >= interval '30 minutes'))::integer AS visits,
      count(*) FILTER (WHERE type = 'film_open')::integer AS opens,
      count(*) FILTER (WHERE type = 'trailer_click')::integer AS trailers,
      count(*) FILTER (WHERE type = 'watch_click')::integer AS watches,
      count(*) FILTER (WHERE type = 'contact_submit')::integer AS contacts,
      count(*) FILTER (WHERE type <> 'pageview')::integer AS events
    FROM events GROUP BY hour ORDER BY hour
  `;
  const counts = new Map(rows.map((row) => [row.hour, row]));
  return Array.from({ length: new Date().getUTCHours() + 1 }, (_, hour) => ({
    label: String(hour).padStart(2, "0") + ":00", ...emptyCounts(), ...counts.get(hour),
  }));
}

export async function realtime() {
  const [row] = await db.$queryRaw<{ active: number }[]>`
    SELECT count(DISTINCT visitor)::integer AS active FROM "AnalyticsEvent"
    WHERE "createdAt" >= now() - interval '5 minutes'
  `;
  return row.active;
}

export function retentionDays() {
  const value = Number(process.env.ANALYTICS_RETENTION_DAYS ?? 90);
  return Number.isInteger(value) && value >= 1 && value <= 365 ? value : 90;
}

export async function rollupAnalytics() {
  const now = today();
  return db.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(24157816)`;
    const [{ earliest }] = await transaction.$queryRaw<{ earliest: Date | null }[]>`
      SELECT min(("createdAt" AT TIME ZONE 'UTC')::date) AS earliest FROM "AnalyticsEvent"
    `;
    let inserted = 0;
    if (earliest && day(earliest) < now) {
      inserted = await transaction.$executeRaw`
        INSERT INTO "AnalyticsDaily" (date, dimension, key, "filmId", views, visitors, visits, opens, trailers, watches, contacts, events)
        ${rawCounts(day(earliest), now)}
        ON CONFLICT DO NOTHING
      `;
      await transaction.$executeRaw`
        INSERT INTO "AnalyticsRollupDay" (date)
        SELECT DISTINCT ("createdAt" AT TIME ZONE 'UTC')::date FROM "AnalyticsEvent"
        WHERE "createdAt" < ${now}::date::timestamp AT TIME ZONE 'UTC'
        ON CONFLICT DO NOTHING
      `;
    }
    const purged = await transaction.$executeRaw`
      DELETE FROM "AnalyticsEvent" WHERE "createdAt" < now() - ${retentionDays()} * interval '1 day'
    `;
    return { inserted, purged };
  }, { timeout: 30000 });
}
