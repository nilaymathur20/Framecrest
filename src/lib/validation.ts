import { z } from "zod";

// ---------------------------------------------------------------------------
// Public
// ---------------------------------------------------------------------------

export const filmStatus = z.enum(["upcoming", "released"]);

export const filmType = z.enum([
  "Short Film",
  "Micro Drama",
  "Film",
  "Web Series",
]);

export const filmQuerySchema = z.object({
  status: filmStatus.optional(),
  type: filmType.optional(),
  genre: z.string().min(1).max(60).optional(),
  year: z.coerce.number().int().min(1900).max(2100).optional(),
});

const webUrl = z.url({ protocol: /^https?$/ });

export const createFilmSchema = z.object({
  title: z.string().trim().max(120),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase words separated by hyphens")
    .max(200)
    .optional(),
  status: filmStatus,
  type: filmType.nullish(),
  director: z.string().trim().max(160).nullish(),
  writer: z.string().trim().max(160).nullish(),
  genres: z.array(z.string().trim().min(1).max(60)).max(10).default([]),
  releaseYear: z.coerce.number().int().min(1900).max(2100).nullish(),
  cast: z.array(z.string().trim().min(1).max(120)).max(30).default([]),
  description: z.string().trim().max(20000),
  thumbnail1: webUrl.or(z.literal("")),
  thumbnail2: webUrl.or(z.literal("")).nullish(),
  trailerUrl: webUrl.nullish(),
  watchUrl: webUrl.nullish(),
  published: z.boolean().default(false),
  // Featured on the home-page hero. The update route clears other films'
  // featured flag when this is true (see the admin film route).
  featured: z.boolean().default(false),
  reviewsEnabled: z.boolean().optional(),
  moderationMode: z.enum(["INHERIT", "OPEN", "APPROVE"]).optional(),
  sortOrder: z.coerce.number().int().min(0).max(100000).default(0),
}).superRefine((film, ctx) => {
  if (!film.published) return;
  const required = {
    title: "Enter a title",
    type: "Choose a film type",
    director: "Enter the director",
    writer: "Enter the writer",
    releaseYear: "Enter the release year",
    genres: "Add at least one genre",
    cast: "Add at least one cast member",
    description: "Enter a description",
    thumbnail1: "Add the first thumbnail",
    thumbnail2: "Add a second thumbnail to publish",
  } as const;
  for (const [field, message] of Object.entries(required)) {
    const value = film[field as keyof typeof required];
    if (!value || (Array.isArray(value) && !value.length)) ctx.addIssue({ code: "custom", path: [field], message });
  }
  if (film.status === "released" && film.releaseYear && film.releaseYear > new Date().getFullYear()) {
    ctx.addIssue({ code: "custom", path: ["releaseYear"], message: "A released film cannot have a future release year" });
  }
});

export const contactSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z.string().trim().email("Enter a valid email address").max(200),
  subject: z.string().trim().max(200).optional().default(""),
  message: z.string().trim().min(10, "Message must be at least 10 characters").max(10000),
  // Honeypot: real users never fill this. We accept any string here and
  // reject it in the route so a bot gets a normal validation-shaped result
  // rather than a signal that honeypots exist.
  company: z.string().max(500).optional().default(""),
  token: z.string().max(2048).optional(),
});

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export const loginSchema = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(1, "Password is required").max(200),
});

export const updateAboutSchema = z.object({
  heading: z.string().trim().min(1).max(120).optional(),
  founderName: z.string().trim().min(1, "Founder name is required").max(160),
  role: z.string().trim().min(1, "Role is required").max(160),
  body: z.string().trim().min(1, "Body text is required").max(20000),
  quote: z.string().trim().min(1, "Pull-quote is required").max(500),
  photoUrl: webUrl.or(z.literal("")).nullish(),
});

export const updateSettingsSchema = z.object({
  tagline: z.string().trim().min(1).max(180).optional(),
  contactEmail: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .max(200)
    .nullish(),
  socialLinks: z
    .record(
      z.string().trim().min(1).max(60),
      webUrl.or(z.literal(""))
    )
    .optional(),
});

export const messageParamsSchema = z.object({
  id: z.string().min(1),
});

export const filmParamsSchema = z.object({
  id: z.string().min(1),
});

export const slugParamsSchema = z.object({
  slug: z.string().min(1).max(200),
});

// ---------------------------------------------------------------------------
// Shared serializers
// ---------------------------------------------------------------------------

export function serializeFilm(f: {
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
  sortOrder: number;
  featured?: boolean;
  reviewsEnabled?: boolean;
  moderationMode?: "INHERIT" | "OPEN" | "APPROVE";
  ratingCount?: number;
  ratingSum?: number;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: f.id,
    slug: f.slug,
    title: f.title,
    status: f.status,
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
    sortOrder: f.sortOrder,
    featured: f.featured,
    reviewsEnabled: f.reviewsEnabled,
    moderationMode: f.moderationMode,
    ratingCount: f.ratingCount,
    ratingSum: f.ratingSum,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
  };
}