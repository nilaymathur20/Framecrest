import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma, ReviewStatus } from "@prisma/client";
import { db } from "./db";
import { hiringJson, hiringOrigin } from "./hiring-protection";
import { requireAdmin } from "./require-admin";
import { reviewResponse } from "./review-api";
import { objectId, reviewSettingsInput, reviewStatuses, studioReplyInput } from "./reviews-shared";
import { lockedFilm, reviewConfig, ReviewError, updateFilmRating } from "./reviews";
import { presentReply, presentReview, reviewLog, reviewPeople, syncReplyCount } from "./review-store";

const action = z.enum(["keep", "hide", "delete", "restore", "pin", "unpin", "permanent"]);
const filter = z.object({
  status: z.enum(reviewStatuses).optional(), filmId: objectId.optional(), q: z.string().max(100).optional(),
  stars: z.coerce.number().int().min(1).max(5).optional(),
  reported: z.enum(["true", "false"]).optional(), hasReplies: z.enum(["true", "false"]).optional(),
  from: z.iso.date().optional(), to: z.iso.date().optional(),
  sort: z.enum(["newest", "oldest", "rating", "reports"]).default("newest"),
  page: z.coerce.number().int().min(1).max(1000).default(1), unread: z.literal("true").optional(),
});
const actions = { keep: "PUBLISHED", hide: "HIDDEN", delete: "DELETED", restore: "PUBLISHED" } as const;

export async function adminReviewStats() {
  const week = new Date(Date.now() - 7 * 86400000);
  const [waiting, recent, ratings, reports] = await Promise.all([
    db.review.count({ where: { status: { in: ["PENDING", "FLAGGED"] } } }),
    db.review.count({ where: { createdAt: { gte: week }, status: { not: "DELETED" } } }),
    db.review.aggregate({ where: { status: "PUBLISHED", film: { published: true, status: "released" } }, _avg: { rating: true } }),
    db.reviewReport.count({ where: { resolved: false } }),
  ]);
  const pendingReplies = await db.reply.count({ where: { status: { in: ["PENDING", "FLAGGED"] } } });
  return { waiting: waiting + pendingReplies, recent, average: ratings._avg.rating, reports };
}

export async function adminReviewList(params: Record<string, string>) {
  const q = filter.parse(params);
  const where: Prisma.ReviewWhereInput = {
    status: q.status, filmId: q.filmId, rating: q.stars, read: q.unread ? false : undefined,
    reportCount: q.reported ? q.reported === "true" ? { gt: 0 } : 0 : undefined,
    replyCount: q.hasReplies ? q.hasReplies === "true" ? { gt: 0 } : 0 : undefined,
    createdAt: { gte: q.from ? new Date(q.from) : undefined, lte: q.to ? new Date(q.to + "T23:59:59.999Z") : undefined },
    OR: q.q ? ["authorName", "body", "title"].map((field) => ({ [field]: { contains: q.q, mode: "insensitive" } })) : undefined,
  };
  const orderBy: Prisma.ReviewOrderByWithRelationInput[] = [];
  if (q.sort === "rating") orderBy.push({ rating: "desc" });
  if (q.sort === "reports") orderBy.push({ reportCount: "desc" });
  orderBy.push({ createdAt: q.sort === "oldest" ? "asc" : "desc" }, { id: "desc" });
  const [rows, count, tabs, films, spikes, replyQueue] = await Promise.all([
    db.review.findMany({ where, orderBy, skip: (q.page - 1) * 25, take: 25, select: {
      id: true, authorName: true, rating: true, title: true, body: true, spoiler: true, status: true, pinned: true,
      read: true, likeCount: true, dislikeCount: true, reportCount: true, createdAt: true, film: { select: { id: true, title: true } },
    } }),
    db.review.count({ where }),
    db.review.groupBy({ by: ["status"], _count: { _all: true } }),
    db.film.findMany({ select: { id: true, title: true }, orderBy: { title: "asc" } }),
    db.reviewSpike.findMany({ where: { resolved: false }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.reply.findMany({ where: { status: { in: ["PENDING", "FLAGGED"] } }, select: { id: true, reviewId: true, authorName: true, body: true }, take: 10 }),
  ]);
  return { rows, count, tabs: Object.fromEntries(tabs.map(({ status, _count }) => [status, _count._all])), films, spikes, replyQueue, page: q.page };
}

export async function adminReviewDetail(id: string) {
  const row = await db.review.findUnique({ where: { id }, include: {
    ...reviewPeople, film: { select: { id: true, title: true, slug: true } },
    replies: { orderBy: { createdAt: "asc" }, take: 200, include: { reports: { orderBy: { createdAt: "desc" }, take: 30 } } },
    reports: { orderBy: { createdAt: "desc" }, take: 100 },
  } });
  if (!row) throw new ReviewError("Review not found.", 404);
  if (!row.read) await db.review.updateMany({ where: { id, read: false }, data: { read: true } });
  const log = await db.moderationLog.findMany({ where: { OR: [
    { targetType: "review", targetId: id }, { targetType: "reply", targetId: { in: row.replies.map(({ id: replyId }) => replyId) } },
  ] }, orderBy: { createdAt: "desc" }, take: 100 });
  const reportFields = ({ id, reason, note, resolved, createdAt }: typeof row.reports[number]) => ({ id, reason, note, resolved, createdAt });
  return { review: { ...presentReview(row, true), film: row.film, keptAt: row.keptAt, reportCount: row.reportCount },
    replies: row.replies.map((reply) => ({ ...presentReply(reply, true), reports: reply.reports.map(reportFields) })),
    reports: row.reports.map(reportFields), log };
}

async function moderateReview(id: string, choice: z.infer<typeof action>, actor: string) {
  const current = await db.review.findUnique({ where: { id }, select: { filmId: true } });
  if (!current) throw new ReviewError("Review not found.", 404);
  return lockedFilm(current.filmId, async (tx) => {
    const review = await tx.review.findUnique({ where: { id } });
    if (!review) throw new ReviewError("Review not found.", 404);
    if (review.status === "DELETED" && choice === "delete") return;
    if (review.status === "DELETED" && (choice === "keep" || choice === "hide")) throw new ReviewError("Restore this review first.", 409);
    if (choice === "permanent") {
      if (review.status !== "DELETED") throw new ReviewError("Move this review to Deleted first.", 409);
      await tx.review.delete({ where: { id } });
    } else if (choice === "pin" || choice === "unpin") {
      if (review.status !== "PUBLISHED") throw new ReviewError("Publish the review before pinning it.", 409);
      if (choice === "pin") await tx.review.updateMany({ where: { filmId: current.filmId, pinned: true }, data: { pinned: false } });
      await tx.review.update({ where: { id }, data: { pinned: choice === "pin", read: true } });
    } else {
      let status: ReviewStatus = actions[choice];
      if (choice === "restore" && review.status === "DELETED") {
        const prior = await tx.moderationLog.findFirst({
          where: { targetType: "review", targetId: id, action: "delete" },
          orderBy: { createdAt: "desc" }, select: { note: true },
        });
        const parsed = z.enum(reviewStatuses).safeParse(prior?.note);
        if (parsed.success && parsed.data !== "DELETED") status = parsed.data;
      }
      if (review.deletedBy === "visitor" && status !== "DELETED") throw new ReviewError("The author removed this review.", 409);
      if (choice === "keep") await tx.reviewReport.updateMany({ where: { reviewId: id }, data: { resolved: true } });
      await tx.review.update({ where: { id }, data: {
        status, read: true, pinned: status === "PUBLISHED" && review.pinned,
        ...(choice === "keep" ? { keptAt: new Date(), keptBy: actor, reportCount: 0 } : {}),
        deletedAt: status === "DELETED" ? review.deletedAt ?? new Date() : null,
        deletedBy: status === "DELETED" ? review.deletedBy ?? actor : null,
      } });
    }
    await updateFilmRating(tx, current.filmId);
    await reviewLog(tx, "review", id, actor, choice, choice === "delete" ? review.status : undefined);
  });
}

export async function adminReviewRequest(request: Request, area: string, parts: string[]) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  if (request.method !== "GET" && !hiringOrigin(request)) throw new ReviewError("Request origin is not allowed.", 403);
  const method = request.method;
  const params = new URL(request.url).searchParams;
  const [key, sub] = parts;
  if (area === "review-settings") {
    if (method === "GET") return reviewResponse(await reviewConfig());
    const data = reviewSettingsInput.parse(await hiringJson(request, 40000));
    await db.$transaction(async (tx) => {
      await tx.reviewSettings.upsert({ where: { id: "singleton" }, create: data, update: data });
      await reviewLog(tx, "settings", "reviews", auth.email, "updated");
    });
    return reviewResponse(await reviewConfig());
  }
  if (area === "reports") {
    if (method === "GET") return reviewResponse(await db.reviewReport.findMany({
      where: { resolved: false }, orderBy: { createdAt: "desc" }, take: 100,
      select: { id: true, kind: true, itemId: true, reviewId: true, reply: { select: { reviewId: true } }, reason: true, note: true, createdAt: true },
    }));
    const id = objectId.parse(key);
    const report = await db.reviewReport.findUnique({ where: { id }, include: { review: true, reply: { include: { review: true } } } });
    if (!report) throw new ReviewError("Report not found.", 404);
    const filmId = report.review?.filmId ?? report.reply?.review.filmId;
    if (!filmId) throw new ReviewError("Reported item not found.", 404);
    await lockedFilm(filmId, async (tx) => {
      await tx.reviewReport.updateMany({ where: { id }, data: { resolved: true } });
      const active = await tx.reviewReport.findMany({ where: { kind: report.kind, itemId: report.itemId, resolved: false },
        select: { networkKey: true, reporterHash: true } });
      const reportCount = new Set(active.map((row) => row.networkKey ?? row.reporterHash)).size;
      if (report.reviewId) await tx.review.updateMany({ where: { id: report.reviewId }, data: { reportCount } });
      if (report.replyId) await tx.reply.updateMany({ where: { id: report.replyId }, data: { reportCount } });
      await reviewLog(tx, report.kind, report.itemId, auth.email, "report_resolved");
    });
    return reviewResponse({ ok: true });
  }
  if (area === "blocks") {
    if (method === "GET") return reviewResponse(await db.visitorBlock.findMany({ orderBy: { createdAt: "desc" }, take: 100,
      select: { id: true, kind: true, reason: true, expiresAt: true, createdAt: true } }));
    if (method === "DELETE") {
      const id = objectId.parse(key ?? params.get("id"));
      await db.$transaction(async (tx) => {
        await tx.visitorBlock.deleteMany({ where: { id } });
        await reviewLog(tx, "block", id, auth.email, "unblocked");
      });
    } else {
      const input = z.object({ id: objectId, kind: z.enum(["review", "reply"]), days: z.union([z.literal(1), z.literal(7), z.literal(30), z.null()]) }).parse(await hiringJson(request));
      const item = input.kind === "review" ? await db.review.findUnique({ where: { id: input.id } }) : await db.reply.findUnique({ where: { id: input.id } });
      if (!item?.tokenHash) throw new ReviewError("Visitor not found.", 404);
      const expiresAt = input.days ? new Date(Date.now() + input.days * 86400000) : null;
      await db.$transaction(async (tx) => {
        const reason = "Review moderation";
        await tx.visitorBlock.create({ data: { kind: "token", hash: item.tokenHash!, expiresAt, reason } });
        if (item.networkKey) await tx.visitorBlock.create({ data: { kind: "ip", hash: item.networkKey, expiresAt, reason } });
        await reviewLog(tx, input.kind, input.id, auth.email, "visitor_blocked", input.days ? `${input.days} days` : "Permanent");
      });
    }
    return reviewResponse({ ok: true });
  }
  if (area === "replies") {
    const id = objectId.parse(key);
    const reply = await db.reply.findUnique({ where: { id }, include: { review: true } });
    if (!reply) throw new ReviewError("Reply not found.", 404);
    const choice = method === "DELETE" ? "delete" : z.object({ action: z.enum(["keep", "hide", "restore", "delete"]) }).strict().parse(await hiringJson(request)).action;
    await lockedFilm(reply.review.filmId, async (tx) => {
      const current = await tx.reply.findUnique({ where: { id } });
      if (!current) throw new ReviewError("Reply not found.", 404);
      if (current.status === "DELETED" && choice === "delete") return;
      if (current.status === "DELETED" && (choice === "keep" || choice === "hide")) throw new ReviewError("Restore this reply first.", 409);
      let status: ReviewStatus = actions[choice];
      const latest = current.status === "DELETED" ? await tx.moderationLog.findFirst({
        where: { targetType: "reply", targetId: id, action: { in: ["deleted", "delete"] } }, orderBy: { createdAt: "desc" },
      }) : null;
      const original = z.enum(reviewStatuses).safeParse(latest?.note);
      if (choice === "restore" && original.success && original.data !== "DELETED") status = original.data;
      if (status !== "DELETED" && latest?.actor === "visitor") throw new ReviewError("The author removed this reply.", 409);
      await tx.reply.update({ where: { id }, data: { status, deletedAt: status === "DELETED" ? new Date() : null,
        reportCount: choice === "keep" ? 0 : undefined } });
      if (choice === "keep") await tx.reviewReport.updateMany({ where: { replyId: id }, data: { resolved: true } });
      await syncReplyCount(tx, reply.reviewId);
      await reviewLog(tx, "reply", id, auth.email, choice, choice === "delete" ? current.status : undefined);
    });
    return reviewResponse({ ok: true });
  }
  if (!key && method === "GET") return reviewResponse(await adminReviewList(Object.fromEntries(params)));
  if (key === "stats" && method === "GET") return reviewResponse(await adminReviewStats());
  if (key === "bulk" && method === "PATCH") {
    const input = z.object({ ids: z.array(objectId).min(1).max(25), action: z.enum(["keep", "hide", "delete", "restore"]) }).strict().parse(await hiringJson(request));
    const failed: string[] = [];
    for (const id of new Set(input.ids)) {
      try { await moderateReview(id, input.action, auth.email); } catch { failed.push(id); }
    }
    return reviewResponse({ ok: !failed.length, failed });
  }
  if (key === "spikes" && method === "PATCH") {
    const { id } = z.object({ id: z.string().max(100) }).parse(await hiringJson(request));
    const entry = await db.reviewSpike.findUnique({ where: { id } });
    if (!entry) throw new ReviewError("Alert not found.", 404);
    await lockedFilm(entry.filmId, async (tx) => {
      await tx.film.update({ where: { id: entry.filmId }, data: { moderationMode: "APPROVE" } });
      await tx.reviewSpike.update({ where: { id }, data: { resolved: true } });
      await reviewLog(tx, "film", entry.filmId, auth.email, "approval_enabled");
    });
    return reviewResponse({ ok: true });
  }
  const id = objectId.parse(key);
  if (method === "GET" && !sub) return reviewResponse(await adminReviewDetail(id));
  if (method === "POST" && sub === "reply") {
    const input = studioReplyInput.parse(await hiringJson(request));
    const review = await db.review.findUnique({ where: { id }, select: { id: true, filmId: true } });
    if (!review) throw new ReviewError("Review not found.", 404);
    return lockedFilm(review.filmId, async (tx) => {
      const settings = await reviewConfig(tx);
      if (input.replyToId && !await tx.reply.count({ where: { id: input.replyToId, reviewId: id, status: "PUBLISHED" } })) throw new ReviewError("Reply not found.", 404);
      const reply = await tx.reply.create({ data: { ...input, reviewId: id, authorName: settings.studioName, isOfficial: true } });
      await syncReplyCount(tx, id);
      await reviewLog(tx, "review", id, auth.email, "official_reply");
      return reviewResponse(presentReply(reply, true), 201);
    });
  }
  const choice = method === "DELETE" && !sub ? (params.get("permanent") === "true" ? "permanent" : "delete")
    : method === "POST" && sub === "restore" ? "restore"
    : method === "PATCH" && !sub ? z.object({ action }).strict().parse(await hiringJson(request)).action : null;
  if (!choice) throw new ReviewError("Not found.", 404);
  await moderateReview(id, choice, auth.email);
  return reviewResponse({ ok: true });
}
