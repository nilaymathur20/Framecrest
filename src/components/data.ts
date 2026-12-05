import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import type { About, Film, Settings } from "@/types/film";

/**
 * Public data access.
 *
 * These read the database directly and are wrapped in `use cache` so the
 * static shell can include them while still letting admin edits invalidate
 * them (the admin routes call `revalidateTag`).
 *
 * Filters are plain serializable args, so each filtered query gets its own
 * cache entry keyed by those args.
 */

export async function fetchFilms(filters: {
  status?: "upcoming" | "released";
  type?: string;
  genre?: string;
  year?: number;
} = {}): Promise<Film[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("films");

  const films = await db.film.findMany({
    where: {
      published: true,
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.type ? { type: filters.type } : {}),
      ...(filters.genre ? { genres: { has: filters.genre } } : {}),
      ...(filters.year ? { releaseYear: filters.year } : {}),
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
  });

  return films.map(toFilm);
}

export async function fetchAbout(): Promise<About | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("about");

  const about = await db.about.findUnique({ where: { id: "singleton" } });
  if (!about) return null;
  return toAbout(about);
}

export async function fetchSettings(): Promise<Settings | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("settings");

  const settings = await db.settings.findUnique({ where: { id: "singleton" } });
  if (!settings) return null;
  return {
    contactEmail: settings.contactEmail,
    tagline: settings.tagline,
    socialLinks: (settings.socialLinks ?? {}) as Record<string, string>,
  };
}

/**
 * The film to feature in the home-page hero (plan 1.3):
 *   1. the single featured film, else
 *   2. the next upcoming film (soonest releaseYear), else
 *   3. the latest released film, else
 *   4. null (hero falls back to the title/tagline-only state).
 *
 * Returns the fields the hero needs (slugs/titles and both stills). Cached
 * under the "films" tag so an admin toggle invalidates it.
 */
export async function fetchFeaturedFilm(): Promise<Film | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("films");

  const featured = await db.film.findFirst({
    where: { published: true, featured: true },
    orderBy: { sortOrder: "asc" },
  });
  if (featured) return toFilm(featured);

  const upcoming = await db.film.findFirst({
    where: { published: true, status: "upcoming" },
    orderBy: [{ releaseYear: "asc" }, { sortOrder: "asc" }],
  });
  if (upcoming) return toFilm(upcoming);

  const released = await db.film.findFirst({
    where: { published: true, status: "released" },
    orderBy: { releaseYear: "desc" },
  });
  if (released) return toFilm(released);

  return null;
}

// ---------------------------------------------------------------------------
// Serializers (Prisma → plain JSON-safe objects)
// ---------------------------------------------------------------------------

type FilmRow = {
  id: string;
  slug: string;
  title: string;
  status: string;
  type: string | null;
  director: string | null;
  writer: string | null;
  genres: string[];
  releaseYear: number | null;
  cast: string[];
  description: string;
  thumbnail1: string;
  thumbnail2: string | null;
  trailerUrl: string | null;
  watchUrl: string | null;
  published: boolean;
  featured: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
};

function toFilm(f: FilmRow): Film {
  return {
    id: f.id,
    slug: f.slug,
    title: f.title,
    status: f.status as Film["status"],
    type: f.type,
    director: f.director,
    writer: f.writer,
    genres: f.genres,
    releaseYear: f.releaseYear,
    cast: f.cast,
    description: f.description,
    thumbnail1: f.thumbnail1,
    thumbnail2: f.thumbnail2,
    trailerUrl: f.trailerUrl,
    watchUrl: f.watchUrl,
    published: f.published,
    featured: f.featured,
    sortOrder: f.sortOrder,
    createdAt: f.createdAt.toISOString(),
    updatedAt: f.updatedAt.toISOString(),
  };
}

function toAbout(a: {
  id: string;
  founderName: string;
  heading: string;
  role: string;
  body: string;
  quote: string;
  photoUrl: string | null;
  updatedAt: Date;
}): About {
  return {
    id: a.id,
    founderName: a.founderName,
    heading: a.heading,
    role: a.role,
    body: a.body,
    quote: a.quote,
    photoUrl: a.photoUrl,
    updatedAt: a.updatedAt.toISOString(),
  };
}