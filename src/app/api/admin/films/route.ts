import { z } from "zod";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { fail, fromZodError, readJson } from "@/lib/api";
import { createFilmSchema, serializeFilm } from "@/lib/validation";
import { syncFilmPeople } from "@/lib/reviews";
import { db } from "@/lib/db";
import { finishFilmDeletions } from "@/lib/pending-film-deletions";
import { mutateAsAdmin } from "@/lib/admin-mutation";
import { filmResult, publicFilmChanged, uniqueFilmSlug } from "@/lib/film-mutations";

const listQuery = z.object({
  status: z.enum(["upcoming", "released"]).optional(),
  published: z.enum(["true", "false"]).optional(),
  q: z.string().trim().max(120).optional(),
  sort: z.enum(["order", "title", "year", "edited"]).default("order"),
  page: z.coerce.number().int().min(1).max(10000).optional(),
});

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  if (await finishFilmDeletions()) publicFilmChanged("expire");
  const parsed = listQuery.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return fromZodError(parsed.error);
  const { status, published, q, sort, page } = parsed.data;
  const rows = await db.film.findMany({
    where: { status, published: published === undefined ? undefined : published === "true" },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
  });
  const needle = q?.toLowerCase();
  const films = needle ? rows.filter((film) =>
    [film.title, film.director, ...film.cast].join(" ").toLowerCase().includes(needle)) : rows;
  if (sort === "title") films.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "year") films.sort((a, b) => (b.releaseYear ?? 0) - (a.releaseYear ?? 0));
  if (sort === "edited") films.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  const result = page ? films.slice((page - 1) * 25, page * 25) : films;
  return NextResponse.json({ films: result.map(serializeFilm), total: films.length, ...(page ? { page } : {}) });
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const parsed = createFilmSchema.safeParse(await readJson(request));
  if (!parsed.success) return fromZodError(parsed.error);
  const { slug: requestedSlug, ...data } = parsed.data;

  const response = await mutateAsAdmin(request, auth.email, "film:create", parsed.data, async (transaction) => {
    if (requestedSlug && await transaction.film.findUnique({ where: { slug: requestedSlug } })) {
      return { body: { error: "That URL slug is already in use", fields: { slug: "Choose a different slug" } }, status: 409 };
    }
    const slug = requestedSlug ?? await uniqueFilmSlug(transaction, data.title);
    const featured = data.featured && data.published;
    if (featured) await transaction.film.updateMany({ where: { featured: true }, data: { featured: false } });
    const film = await transaction.film.create({ data: { ...data, slug, title: data.title || "Untitled draft", featured } });
    await syncFilmPeople(transaction, film);
    return filmResult(film, 201);
  });
  if (response.ok) publicFilmChanged();
  return response;
}
