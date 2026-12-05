import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { fail, fromZodError, readJson } from "@/lib/api";
import { createFilmSchema, serializeFilm } from "@/lib/validation";
import { reviewLock, syncFilmPeople } from "@/lib/reviews";
import { db } from "@/lib/db";
import { mutateAsAdmin } from "@/lib/admin-mutation";
import { cleanUnusedImages, filmResult, publicFilmChanged, uniqueFilmSlug } from "@/lib/film-mutations";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const film = await db.film.findUnique({ where: { id: (await params).id } });
  return film ? NextResponse.json({ film: serializeFilm(film) }) : fail("Film not found", 404);
}

export async function PUT(request: Request, { params }: RouteContext) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const parsed = createFilmSchema.safeParse(await readJson(request));
  if (!parsed.success) return fromZodError(parsed.error);
  const data = parsed.data;
  let oldImages: (string | null)[] = [];
  const response = await mutateAsAdmin(request, auth.email, `film:update:${id}`, data, async (transaction) => {
    await reviewLock(transaction, id);
    const previous = await transaction.film.findUnique({ where: { id } });
    if (!previous) return { body: { error: "Film not found" }, status: 404 };
    const slug = data.slug ?? previous.slug;
    if (await transaction.film.findFirst({ where: { slug, id: { not: id } } })) {
      return { body: { error: "That URL slug is already in use", fields: { slug: "Choose a different slug" } }, status: 409 };
    }
    const featured = data.featured && data.published;
    if (featured) await transaction.film.updateMany({ where: { featured: true, id: { not: id } }, data: { featured: false } });
    const film = await transaction.film.update({ where: { id }, data: {
      ...data, slug, featured, title: data.title || "Untitled draft", sortOrder: previous.sortOrder,
    } });
    await syncFilmPeople(transaction, film);
    oldImages = [previous.thumbnail1, previous.thumbnail2].filter((image) => image !== film.thumbnail1 && image !== film.thumbnail2);
    return filmResult(film);
  });
  if (response.ok) {
    publicFilmChanged(!data.published || oldImages.length ? "expire" : "refresh");
    await cleanUnusedImages(oldImages);
  }
  return response;
}

export async function POST(request: Request, { params }: RouteContext) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  return mutateAsAdmin(request, auth.email, `film:duplicate:${id}`, null, async (transaction) => {
    const source = await transaction.film.findUnique({ where: { id } });
    if (!source) return { body: { error: "Film not found" }, status: 404 };
    const { id: _id, createdAt, updatedAt, ratingCount, ratingSum, ratingDist, ...data } = source;
    const slug = await uniqueFilmSlug(transaction, source.slug + "-copy");
    const copy = await transaction.film.create({ data: {
      ...data, slug, title: source.title.slice(0, 113) + " (copy)", featured: false, published: false,
    } });
    await syncFilmPeople(transaction, copy);
    return filmResult(copy, 201);
  });
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  let images: (string | null)[] = [];
  const response = await mutateAsAdmin(request, auth.email, `film:delete:${id}`, null, async (transaction) => {
    await reviewLock(transaction, id);
    const film = await transaction.film.findUnique({ where: { id } });
    if (film) {
      await transaction.film.delete({ where: { id } });
      images = [film.thumbnail1, film.thumbnail2];
    }
    return { body: { ok: true }, status: 200 };
  });
  if (response.ok) {
    publicFilmChanged("expire");
    await cleanUnusedImages(images);
  }
  return response;
}
