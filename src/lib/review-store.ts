import type { Prisma, Reply } from "@prisma/client";
import { db } from "./db";
import { ReviewError, type Transaction } from "./reviews";
import { objectId, reviewSorts, type PublicReply, type PublicReview } from "./reviews-shared";

export const reviewPeople = { people: { include: { person: true } } } as const;
type StoredReview = Prisma.ReviewGetPayload<{ include: typeof reviewPeople }>;

export function presentReview(row: StoredReview, showDislikes: boolean): PublicReview {
  return {
    id: row.id, authorName: row.authorName, title: row.title, body: row.body, rating: row.rating,
    status: row.status, spoiler: row.spoiler, pinned: row.pinned, replyCount: row.replyCount,
    createdAt: row.createdAt.toISOString(), editedAt: row.editedAt?.toISOString() ?? null,
    likeCount: row.likeCount, dislikeCount: showDislikes ? row.dislikeCount : undefined,
    people: row.people.filter(({ person }) => person.active).map(({ person, rating, comment }) => ({
      personId: person.id, name: person.name, role: person.role, rating, comment,
    })),
  };
}

export function presentReply(row: Reply, showDislikes: boolean, replyToName?: string): PublicReply {
  return {
    id: row.id, reviewId: row.reviewId, authorName: row.authorName, body: row.body, isOfficial: row.isOfficial,
    createdAt: row.createdAt.toISOString(), editedAt: row.editedAt?.toISOString() ?? null, status: row.status,
    likeCount: row.likeCount, dislikeCount: showDislikes ? row.dislikeCount : undefined, replyToName,
  };
}

export async function listReviews(filmId: string, query: URLSearchParams, showDislikes: boolean) {
  const sort = query.get("sort") ?? "top";
  if (!reviewSorts.some((value) => value === sort)) throw new ReviewError("Invalid sort.", 400);
  const stars = query.get("stars");
  if (stars && !/^[1-5]$/.test(stars)) throw new ReviewError("Invalid star filter.", 400);
  const where = { filmId, status: "PUBLISHED" as const, rating: stars ? Number(stars) : undefined };
  const orderBy: Prisma.ReviewOrderByWithRelationInput[] = [{ pinned: "desc" }];
  if (sort === "top") orderBy.push({ score: "desc" });
  if (sort === "highest" || sort === "lowest") orderBy.push({ rating: sort === "highest" ? "desc" : "asc" });
  orderBy.push({ createdAt: "desc" }, { id: "desc" });
  const cursor = query.get("cursor");
  const cursorRow = cursor && objectId.safeParse(cursor).success
    ? await db.review.findFirst({ where: { ...where, id: cursor }, select: { id: true } }) : null;
  const rows = await db.review.findMany({
    where, orderBy, include: reviewPeople, take: 11,
    ...(cursorRow ? { cursor: cursorRow, skip: 1 } : {}),
  });
  return { items: rows.slice(0, 10).map((row) => presentReview(row, showDislikes)),
    cursor: rows.length > 10 ? rows[9].id : null };
}

export async function listReplies(reviewId: string, query: URLSearchParams, showDislikes: boolean) {
  const where = { reviewId, status: "PUBLISHED" as const };
  const cursor = query.get("cursor");
  const cursorRow = cursor && objectId.safeParse(cursor).success
    ? await db.reply.findFirst({ where: { ...where, id: cursor }, select: { id: true } }) : null;
  const rows = await db.reply.findMany({ where, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 21,
    ...(cursorRow ? { cursor: cursorRow, skip: 1 } : {}) });
  const ids = rows.flatMap((row) => row.replyToId ? [row.replyToId] : []);
  const names = new Map((ids.length ? await db.reply.findMany({
    where: { ...where, id: { in: ids } }, select: { id: true, authorName: true },
  }) : []).map((reply) => [reply.id, reply.authorName]));
  return {
    items: rows.slice(0, 20).map((row) => presentReply(row, showDislikes, names.get(row.replyToId ?? ""))),
    cursor: rows.length > 20 ? rows[19].id : null,
  };
}

export async function reviewLog(tx: Transaction, targetType: string, targetId: string, actor: string, action: string, note?: string) {
  await tx.moderationLog.create({ data: { targetType, targetId, actor, action, note } });
}

export async function syncReplyCount(tx: Transaction, reviewId: string) {
  const replyCount = await tx.reply.count({ where: { reviewId, status: "PUBLISHED" } });
  await tx.review.update({ where: { id: reviewId }, data: { replyCount } });
}
