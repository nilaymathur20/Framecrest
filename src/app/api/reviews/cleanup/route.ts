import { safeEqual } from "@/lib/auth";
import { db } from "@/lib/db";
import { lockedFilm, reviewConfig, updateFilmRating } from "@/lib/reviews";
import { reviewLog, syncReplyCount } from "@/lib/review-store";
import { reviewEndpoint, reviewResponse } from "@/lib/review-api";
import { revalidateTag } from "next/cache";

export const maxDuration = 60;

async function handler(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32 || !safeEqual(request.headers.get("authorization") ?? "", "Bearer " + secret)) {
    return reviewResponse({ error: "Unauthorized" }, 401);
  }
  return reviewEndpoint(async () => {
    const now = new Date();
    const config = await reviewConfig();
    const deletedAt = { lte: new Date(now.getTime() - config.deletedRetentionDays * 86400000) };
    const status = "DELETED" as const;
    const [reviews, replies, rates, blocks] = await Promise.all([
      db.review.findMany({ where: { status, deletedAt }, take: 200, select: { id: true, filmId: true } }),
      db.reply.findMany({ where: { status, deletedAt }, take: 200, select: { id: true, reviewId: true, review: { select: { filmId: true } } } }),
      db.reviewRate.deleteMany({ where: { expiresAt: { lte: now } } }),
      db.visitorBlock.deleteMany({ where: { expiresAt: { lte: now } } }),
    ]);
    const filmIds = new Set([...reviews.map((item) => item.filmId), ...replies.map((item) => item.review.filmId)]);
    for (const filmId of filmIds) {
      await lockedFilm(filmId, async (tx) => {
        for (const { id } of reviews.filter((item) => item.filmId === filmId)) {
          const removed = await tx.review.deleteMany({ where: { id, deletedAt, status } });
          if (removed.count) await reviewLog(tx, "review", id, "system", "retention_purged");
        }
        for (const { id, reviewId } of replies.filter((item) => item.review.filmId === filmId)) {
          const removed = await tx.reply.deleteMany({ where: { id, deletedAt, status } });
          if (removed.count) {
            await syncReplyCount(tx, reviewId);
            await reviewLog(tx, "reply", id, "system", "retention_purged");
          }
        }
        await updateFilmRating(tx, filmId);
      });
    }
    // Reconcile a rotating batch without placing a catalogue-wide lock on live review requests.
    const total = await db.film.count();
    if (total) {
      const start = (Math.floor(now.getTime() / 86400000) * 100) % total;
      const films = await db.film.findMany({ orderBy: { id: "asc" }, skip: start, take: 100, select: { id: true } });
      for (const { id } of films) if (!filmIds.has(id)) await lockedFilm(id, (tx) => updateFilmRating(tx, id));
    }
    revalidateTag("film-reviews", { expire: 0 });
    return reviewResponse({ reviewCandidates: reviews.length, replyCandidates: replies.length, ratesPurged: rates.count, blocksPurged: blocks.count });
  });
}
export { handler as POST, handler as GET };
