import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import type { Film, FilmPerson, Prisma, ReviewStatus } from "@prisma/client";
import { db } from "./db";
import { reviewDefaults, reviewSettingsInput, type ReviewSummary } from "./reviews-shared";
import { hiringOrigin } from "./hiring-protection";

export type Transaction = Prisma.TransactionClient;
export type ItemKind = "review" | "reply";
type Rate = keyof typeof reviewDefaults.rateLimits;

export const visibleFilmSelect = { id: true, slug: true, title: true, status: true, published: true, reviewsEnabled: true,
  moderationMode: true, ratingCount: true, ratingSum: true, ratingDist: true } satisfies Prisma.FilmSelect;
export type ReviewFilm = Pick<Film, keyof typeof visibleFilmSelect>;

export class ReviewError extends Error {
  constructor(message: string, readonly status: number = 422) { super(message); }
}

export async function reviewConfig(database: Pick<Transaction, "reviewSettings"> = db) {
  const stored = await database.reviewSettings.findUnique({ where: { id: "singleton" } });
  const parsed = reviewSettingsInput.safeParse(stored);
  return { ...reviewDefaults, ...parsed.data };
}

export const secretForReviews = () => process.env.REVIEW_SECRET ?? process.env.JWT_SECRET;
export const reviewVerificationReady = () => process.env.NODE_ENV === "development" ||
  Boolean(process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY);

function digest(label: string, value: string) {
  const secret = secretForReviews();
  if (!secret || secret.length < 32) throw new ReviewError("Reviews are temporarily unavailable.", 503);
  return createHmac("sha256", secret).update(label + "\0" + value).digest("hex");
}
export const makeVisitorToken = () => randomBytes(32).toString("base64url");
export function visitorToken(request: Request) {
  const token = request.headers.get("x-review-token");
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? digest("review-token", token) : null;
}

function network(request: Request) {
  const trusted = process.env.REVIEW_IP_HEADER || process.env.HIRING_IP_HEADER ||
    (process.env.VERCEL === "1" ? "x-vercel-forwarded-for" : undefined);
  const header = trusted ? request.headers.get(trusted)?.split(",").at(-1)?.trim() : null;
  if (!header || !isIP(header)) return { ipHash: null, networkKey: null };
  const date = new Date().toISOString().slice(0, 10);
  return { ipHash: digest("review-network-" + date, header), networkKey: digest("review-network-block", header) };
}

export async function guardReviewWrite(request: Request, mode: Rate, input: { company?: string; token?: string } = {}, verify = false) {
  if (!hiringOrigin(request)) throw new ReviewError("Request origin is not allowed.", 403);
  if (input.company) throw new ReviewError("The submission could not be accepted.", 400);
  const tokenHash = visitorToken(request);
  if (!tokenHash) throw new ReviewError("Start a review session and try again.", 401);
  const { ipHash, networkKey } = network(request);
  const now = new Date();
  const config = await reviewConfig();
  const block = await db.visitorBlock.findFirst({ where: {
    OR: [{ kind: "token", hash: tokenHash }, ...(networkKey ? [{ kind: "ip", hash: networkKey }] : [])],
    AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }],
  }, select: { id: true } });
  if (block) throw new ReviewError("This visitor is blocked from review activity.", 403);
  if (verify && !await reviewProof(input.token)) throw new ReviewError("Complete the spam check and try again.", 422);
  if (!verify && mode !== "vote") throw new ReviewError("Verification required.", 403);
  if (mode !== "vote" && !config.reviewsEnabled) throw new ReviewError("Reviews are currently disabled.", 409);

  const span = mode === "review" ? 86_400_000 : 3_600_000;
  const start = Math.floor(now.getTime() / span) * span;
  const expires = new Date(start + span);
  const identities = ipHash ? ["network:" + ipHash, "visitor:" + tokenHash] : ["visitor:" + tokenHash];
  await db.$transaction(async (tx) => {
    for (const identity of identities) {
      const key = `${mode}:${start}:${identity}`;
      const [row] = await tx.$queryRaw<{ count: number }[]>`
        INSERT INTO "ReviewRate" (key, count, "expiresAt") VALUES (${key}, 1, ${expires})
        ON CONFLICT (key) DO UPDATE SET count = "ReviewRate".count + 1
        WHERE "ReviewRate".count < ${config.rateLimits[mode]}
        RETURNING count
      `;
      if (!row) throw new ReviewError("Too many requests. Please try again later.", 429);
    }
  });
  return { tokenHash, ipHash, networkKey, config };
}

async function reviewProof(token?: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return process.env.NODE_ENV === "development";
  if (!token) return false;
  try {
    const answer = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", signal: AbortSignal.timeout(5000), body: new URLSearchParams({ secret, response: token, idempotency_key: randomUUID() }),
    });
    const result = await answer.json() as { success?: boolean; action?: string; hostname?: string };
    const hostname = process.env.NEXT_PUBLIC_SITE_URL ? new URL(process.env.NEXT_PUBLIC_SITE_URL).hostname : null;
    return result.success === true && result.action === "reviews" && (!hostname || result.hostname === hostname);
  } catch { return false; }
}

export function assertReviews(film: ReviewFilm | null, config: Awaited<ReturnType<typeof reviewConfig>>, writing = false) {
  if (!film?.published) throw new ReviewError("Film not found.", 404);
  if (film.status !== "released") throw new ReviewError("Reviews open after release.", 409);
  if (!film.reviewsEnabled || !config.reviewsEnabled) throw new ReviewError("Reviews are closed for this film.", 409);
  if (writing && !reviewVerificationReady()) throw new ReviewError("Review submissions are temporarily unavailable.", 503);
  return film;
}

const reserved = (name: string) => name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");
export function checkReviewContent(author: string, texts: string[], config: Awaited<ReturnType<typeof reviewConfig>>) {
  const normalized = reserved(author);
  const names = [...reviewDefaults.reservedNames, ...config.reservedNames, config.studioName].map(reserved).filter(Boolean);
  if (names.some((name) => normalized === name || (name.length >= 5 && normalized.startsWith(name)))) {
    throw new ReviewError("Choose a different name. This name is reserved.");
  }
  if (!config.allowLinks && texts.some((text) => /https?:|www\.|\b(?:[a-z\d-]+\.)+(?:com|net|org|in|io|co|ly|me)\b|\b[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(text))) {
    throw new ReviewError("Remove links and email addresses before submitting.");
  }
  const words = texts.join(" ").normalize("NFKC").toLowerCase();
  return config.blockedWords.some((word) => words.includes(word.toLowerCase()));
}

export function moderationStatus(film: ReviewFilm, config: Awaited<ReturnType<typeof reviewConfig>>, filtered: boolean): ReviewStatus {
  if (filtered) return "FLAGGED";
  return (film.moderationMode === "INHERIT" ? config.defaultModeration : film.moderationMode) === "APPROVE" ? "PENDING" : "PUBLISHED";
}

export async function lockedFilm<T>(filmId: string, work: (tx: Transaction) => Promise<T>) {
  return db.$transaction(async (tx) => {
    await reviewLock(tx, filmId);
    return work(tx);
  }, { timeout: 10000 });
}
export async function reviewLock(tx: Transaction, filmId: string) {
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(71541, hashtext(${filmId}))`;
}

export async function syncFilmPeople(tx: Transaction, film: Pick<Film, "id" | "director" | "writer" | "cast">) {
  const credits = [
    ...film.director ? [{ name: film.director, role: "DIRECTOR" as const }] : [],
    ...film.writer ? [{ name: film.writer, role: "WRITER" as const }] : [],
    ...film.cast.map((name) => ({ name, role: "CAST" as const })),
  ].filter(({ name }) => name.trim());
  const saved = await tx.filmPerson.findMany({ where: { filmId: film.id } });
  const claimed = new Set<string>();
  for (const [sortOrder, entry] of credits.entries()) {
    const name = entry.name.trim();
    const match = saved.find((person) => person.role === entry.role && person.name.toLowerCase() === name.toLowerCase());
    if (match && !claimed.has(match.id)) {
      claimed.add(match.id);
      if (!match.active || match.name !== name || match.sortOrder !== sortOrder) {
        await tx.filmPerson.update({ where: { id: match.id }, data: { name, active: true, sortOrder } });
      }
    } else if (!match) {
      const credit = await tx.filmPerson.create({ data: { filmId: film.id, name, role: entry.role, sortOrder } });
      saved.push(credit);
      claimed.add(credit.id);
    }
  }
  await tx.filmPerson.updateMany({ where: { filmId: film.id, active: true, id: { notIn: [...claimed] } }, data: { active: false } });
}

export async function updateFilmRating(tx: Transaction, filmId: string) {
  const counts = await tx.review.groupBy({ by: ["rating"], where: { filmId, status: "PUBLISHED" }, _count: { _all: true } });
  const ratingCount = counts.reduce((sum, item) => sum + item._count._all, 0);
  const ratingSum = counts.reduce((sum, item) => sum + item.rating * item._count._all, 0);
  const ratingDist = Object.fromEntries(counts.map((item) => [String(item.rating), item._count._all]));
  // Rating updates should not reorder the catalogue by the last editorial change.
  await tx.$executeRaw`
    UPDATE "Film" SET "ratingCount" = ${ratingCount}, "ratingSum" = ${ratingSum}, "ratingDist" = ${JSON.stringify(ratingDist)}::jsonb WHERE id = ${filmId}
  `;
  await tx.$executeRaw`
    UPDATE "FilmPerson" AS p SET
      "ratingCount" = (SELECT count(*) FROM "PersonRating" pr JOIN "Review" r ON r.id = pr."reviewId" WHERE pr."personId" = p.id AND r.status = 'PUBLISHED'),
      "ratingSum" = (SELECT COALESCE(sum(pr.rating), 0) FROM "PersonRating" pr JOIN "Review" r ON r.id = pr."reviewId" WHERE pr."personId" = p.id AND r.status = 'PUBLISHED')
    WHERE p."filmId" = ${filmId}
  `;
}

export function reviewFingerprint(body: string) {
  const normalized = body.normalize("NFKC").toLowerCase().replace(/(.)\1{2,}/gu, "$1$1").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return normalized ? createHash("sha256").update(normalized).digest("hex") : null;
}

export async function isDuplicateReview(tx: Transaction, filmId: string, body: string, fingerprint: string | null, excludeId?: string) {
  if (!fingerprint) return false;
  const relevant = { filmId, id: excludeId ? { not: excludeId } : undefined, status: { not: "DELETED" as const } };
  if (await tx.review.findFirst({ where: { ...relevant, fingerprint }, select: { id: true } })) return true;
  const words = (value: string) => new Set(value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const candidate = words(body);
  if (candidate.size < 8) return false;
  const prior = await tx.review.findMany({ where: { ...relevant, body: { not: null } }, orderBy: { createdAt: "desc" }, take: 30, select: { body: true } });
  return prior.some(({ body: text }) => {
    const other = words(text ?? "");
    const overlap = [...candidate].filter((word) => other.has(word)).length;
    return overlap / (candidate.size + other.size - overlap) >= .92;
  });
}

export function wilson(likes: number, dislikes: number) {
  const total = likes + dislikes;
  if (total === 0) return 0;
  const p = likes / total;
  const z = 1.96;
  return (p + z * z / (2 * total) - z * Math.sqrt((p * (1 - p) + z * z / (4 * total)) / total)) / (1 + z * z / total);
}

export async function reviewSummary(film: ReviewFilm, database: Pick<Transaction, "filmPerson" | "review" | "reviewSettings"> = db): Promise<ReviewSummary> {
  const config = await reviewConfig(database);
  const available = film.status === "released" && film.reviewsEnabled && config.reviewsEnabled;
  const writable = available && reviewVerificationReady();
  const [people, top] = available ? await Promise.all([
    database.filmPerson.findMany({ where: { filmId: film.id, active: true }, orderBy: { sortOrder: "asc" } }),
    database.review.findFirst({ where: { filmId: film.id, status: "PUBLISHED", spoiler: false, body: { not: null } },
      orderBy: [{ pinned: "desc" }, { score: "desc" }, { id: "desc" }], select: { authorName: true, rating: true, body: true } }),
  ]) : [[], null] as [FilmPerson[], null];
  return {
    available, writable, count: available ? film.ratingCount : 0,
    average: available && film.ratingCount >= config.minRatingsToShow ? film.ratingSum / film.ratingCount : null,
    distribution: available ? film.ratingDist as Record<string, number> : {},
    message: film.status !== "released" ? "Reviews open after release." : !available ? "Reviews are closed for this film." :
      !writable ? "Review submissions are temporarily unavailable." : "",
    showDislikes: config.showDislikes,
    people: people.map(({ id, name, role, ratingCount, ratingSum }) => ({ id, name, role, count: ratingCount,
      average: ratingCount ? ratingSum / ratingCount : null })),
    guidelines: config.guidelinesText, siteKey: process.env.TURNSTILE_SITE_KEY,
    top: top ? { authorName: top.authorName, rating: top.rating, excerpt: top.body?.slice(0, 150) ?? null } : null,
  };
}
