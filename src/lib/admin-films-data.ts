import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/require-admin";
import type { Film } from "@/types/film";

export type AdminFilmRow = {
  id: string;
  slug: string;
  title: string;
  status: string;
  type: string | null;
  director: string | null;
  cast: string[];
  releaseYear: number | null;
  published: boolean;
  thumbnail1: string;
  featured: boolean;
  ratingCount: number;
  ratingSum: number;
  sortOrder: number;
  updatedAt: string;
};

export async function getAdminFilms(): Promise<AdminFilmRow[] | null> {
  const auth = await requireAdmin();
  if (auth instanceof Response) return null;

  const rows = await db.film.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      type: true,
      director: true,
      cast: true,
      releaseYear: true,
      thumbnail1: true,
      published: true,
      featured: true,
      ratingCount: true,
      ratingSum: true,
      sortOrder: true,
      updatedAt: true,
    },
  });

  return rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }));
}

export async function getFilmById(id: string): Promise<Film | null> {
  const auth = await requireAdmin();
  if (auth instanceof Response) return null;

  const row = await db.film.findUnique({ where: { id } });
  if (!row) return null;
  return {
    ...row,
    status: row.status as Film["status"],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Set one film as the home-page hero and clear `featured` on every other
 * film, in a single transaction. Called from the admin update route whenever
 * the `featured` flag is switched on.
 */
export async function setFeaturedFilm(
  id: string,
  featured: boolean
): Promise<boolean> {
  const auth = await requireAdmin();
  if (auth instanceof Response) return false;

  try {
    await db.$transaction(async (tx) => {
      if (featured) {
        await tx.film.updateMany({ where: { id: { not: id } }, data: { featured: false } });
      }
      await tx.film.update({ where: { id }, data: { featured } });
    });
    return true;
  } catch {
    return false;
  }
}