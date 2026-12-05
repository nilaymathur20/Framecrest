import { db } from "./db";
import { breakdown, emptyCounts, type ReportRow } from "./analytics-report";

export const filmSorts = ["opens", "trailers", "watches", "title"] as const;

export async function filmPerformance(rows: ReportRow[], sort: typeof filmSorts[number] = "opens") {
  const films = await db.film.findMany({
    select: { id: true, slug: true, title: true, thumbnail1: true, published: true },
    orderBy: { title: "asc" },
  });
  const counts = new Map(breakdown(rows, "film").map((row) => [row.key, row]));
  const result = films.map((film) => ({
    ...film,
    ...(counts.get(film.id) ?? emptyCounts()),
  }));
  return sort === "title" ? result : result.sort((a, b) => b[sort] - a[sort] || a.title.localeCompare(b.title));
}
