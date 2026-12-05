import { revalidateTag } from "next/cache";
import { sendHiringEmail } from "./hiring-email";
import { after, connection, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "./db";
import { hiringJson, hiringOrigin } from "./hiring-protection";
import { objectId, reportInput, replyInput, reviewInput, voteInput } from "./reviews-shared";
import { assertReviews, checkReviewContent, guardReviewWrite, isDuplicateReview, lockedFilm, makeVisitorToken,
  moderationStatus, reviewConfig, ReviewError, reviewFingerprint, reviewSummary, updateFilmRating, visibleFilmSelect, visitorToken,
  wilson, type ItemKind, type Transaction } from "./reviews";
import { listReplies, listReviews, presentReply, presentReview, reviewLog, reviewPeople, syncReplyCount } from "./review-store";

export function reviewResponse(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function reviewEndpoint(work: () => Promise<Response>, request?: Request) {
  if (request?.method === "GET") await connection();
  try {
    const response = await work();
    if (response.ok && request && request.method !== "GET" && !/\/(vote|identity)$/.test(new URL(request.url).pathname)) {
      revalidateTag("film-reviews", { expire: 0 });
    }
    return response;
  }
  catch (error) {
    if (error instanceof ReviewError) return reviewResponse({ error: error.message }, error.status);
    if (error instanceof z.ZodError) return reviewResponse({
      error: error.issues[0]?.message ?? "Check the submitted fields.",
      fields: Object.fromEntries(error.issues.map((issue) => [issue.path.join("."), issue.message])),
    }, 422);
    console.error("Review request failed", error instanceof Error ? error.name : "Unknown error");
    return reviewResponse({ error: "The review request could not be completed. Try again." }, 500);
  }
}

export async function issueReviewIdentity(request: Request) {
  if (!hiringOrigin(request)) return reviewResponse({ error: "Request origin is not allowed." }, 403);
  return reviewResponse({ token: makeVisitorToken() });
}

export async function filmReviews(request: Request, slug: string, view: string[]) {
  const film = await db.film.findUnique({ where: { slug }, select: visibleFilmSelect });
  if (!film?.published) throw new ReviewError("Film not found.", 404);
  if (request.method === "POST" && !view.length) return writeReview(request, film.id);
  if (request.method !== "GET" || view.length > 1) throw new ReviewError("Not found.", 404);
  if (view[0] === "summary") return reviewResponse(await reviewSummary(film));
  const config = await reviewConfig();
  assertReviews(film, config);
  if (view[0] === "mine") {
    const tokenHash = visitorToken(request);
    if (!tokenHash) return reviewResponse({ review: null, votes: {}, replies: [] });
    const [review, votes, replies] = await Promise.all([
      db.review.findUnique({ where: { filmId_tokenHash: { filmId: film.id, tokenHash } }, include: reviewPeople }),
      db.reviewVote.findMany({ where: { voterHash: tokenHash, OR: [
        { review: { filmId: film.id } }, { reply: { review: { filmId: film.id } } },
      ] }, select: { itemId: true, value: true } }),
      db.reply.findMany({ where: { tokenHash, review: { filmId: film.id }, status: { not: "DELETED" } }, select: { id: true } }),
    ]);
    return reviewResponse({ review: review && presentReview(review, config.showDislikes),
      votes: Object.fromEntries(votes.map(({ itemId, value }) => [itemId, value])), replies: replies.map(({ id }) => id) });
  }
  if (view.length) throw new ReviewError("Not found.", 404);
  return reviewResponse(await listReviews(film.id, new URL(request.url).searchParams, config.showDislikes));
}

async function writeReview(request: Request, filmId: string, existing?: string) {
  const input = reviewInput.parse(await hiringJson(request));
  const access = await guardReviewWrite(request, "review", input, true);
  const review = await lockedFilm(filmId, async (tx) => {
    const config = await reviewConfig(tx);
    const film = assertReviews(await tx.film.findUnique({ where: { id: filmId }, select: visibleFilmSelect }), config, true);
    const prior = await tx.review.findUnique({ where: { filmId_tokenHash: { filmId, tokenHash: access.tokenHash } } });
    if (existing && prior?.id !== existing) throw new ReviewError("Review not found.", 404);
    if (!existing && prior && prior.status !== "DELETED") throw new ReviewError("You already rated this film. Edit your review instead.", 409);
    if (prior?.status === "DELETED") throw new ReviewError("This review has been removed.", 409);
    if (prior?.status === "HIDDEN") throw new ReviewError("This review was hidden by the studio.", 403);
    const flagged = checkReviewContent(input.authorName, [input.title, input.body, ...input.people.map(({ comment }) => comment)], config);
    const fingerprint = reviewFingerprint(input.body);
    if (await isDuplicateReview(tx, filmId, input.body, fingerprint, prior?.id)) {
      throw new ReviewError("A very similar review already exists. Share your own experience.", 409);
    }
    const people = await tx.filmPerson.count({ where: { filmId, active: true, id: { in: input.people.map(({ personId }) => personId) } } });
    if (people !== input.people.length) throw new ReviewError("Choose people credited on this film.");
    const calculated = moderationStatus(film, config, flagged);
    const status = prior?.status === "FLAGGED" && calculated === "PUBLISHED" ? "PENDING" : calculated;
    const data = {
      authorName: input.authorName, title: input.title || null, body: input.body || null, rating: input.rating,
      spoiler: input.spoiler, fingerprint, status, people: { create: input.people },
    };
    const row = prior ? await tx.review.update({ where: { id: prior.id }, include: reviewPeople, data: {
      ...data, people: { ...data.people, deleteMany: {} }, editedAt: new Date(), deletedAt: null, deletedBy: null,
      keptAt: null, keptBy: null, pinned: status === "PUBLISHED" && prior.pinned, read: false,
    } }) : await tx.review.create({ include: reviewPeople, data: {
      ...data, filmId, tokenHash: access.tokenHash, ipHash: access.ipHash, networkKey: access.networkKey,
    } });
    await updateFilmRating(tx, filmId);
    await reviewLog(tx, "review", row.id, "visitor", prior ? "edited" : "submitted");
    const spike = !prior ? await detectSpike(tx, filmId, film.title) : null;
    return { review: presentReview(row, config.showDislikes), recipients: config.reviewNotifyEmails, title: film.title, spike };
  });
  if (!existing && review.recipients.length) after(async () => {
    await sendHiringEmail(review.recipients, "New Framecrest film review",
      `A new review for ${review.title} is available in the Reviews queue.`, "review-" + review.review.id);
    if (review.spike) await sendHiringEmail(review.recipients, "Framecrest review spike",
      `${review.title}: ${review.spike.reason}`, "review-spike-" + review.spike.id);
  });
  return reviewResponse(review.review, existing ? 200 : 201);
}

async function detectSpike(tx: Transaction, filmId: string, filmTitle: string) {
  const now = new Date();
  const since = new Date(now.getTime() - 900_000);
  const [total, oneStar] = await Promise.all([
    tx.review.count({ where: { filmId, createdAt: { gte: since } } }),
    tx.review.count({ where: { filmId, createdAt: { gte: since }, rating: 1 } }),
  ]);
  if (total < 12 && oneStar < 6) return;
  const bucket = new Date(Math.floor(now.getTime() / 3600000) * 3600000);
  const id = filmId + ":" + bucket.toISOString();
  const reason = `${total} reviews, including ${oneStar} one-star ratings, in 15 minutes.`;
  return tx.reviewSpike.upsert({ where: { id }, create: { id, filmId, filmTitle, reason }, update: { reason } });
}

async function target(kind: ItemKind, id: string, database: Pick<Transaction, "review" | "reply"> = db) {
  const reply = kind === "reply" ? await database.reply.findUnique({ where: { id } }) : null;
  const review = await database.review.findUnique({ where: { id: kind === "review" ? id : reply?.reviewId ?? "" } });
  if (!review || (kind === "reply" && !reply)) throw new ReviewError("Review or reply not found.", 404);
  return { review, reply, item: reply ?? review };
}

export async function reviewItem(request: Request, kind: ItemKind, path: string[]) {
  if (path.length > 2) throw new ReviewError("Not found.", 404);
  const [id, action] = path;
  if (!objectId.safeParse(id).success) throw new ReviewError("Not found.", 404);
  const original = await target(kind, id);
  const filmId = original.review.filmId;
  const method = request.method;
  if (method === "PATCH" && !action && kind === "review") return writeReview(request, filmId, id);
  const config = await reviewConfig();
  if (method !== "DELETE") assertReviews(await db.film.findUnique({ where: { id: filmId }, select: visibleFilmSelect }), config);
  if (method === "GET" && action === "replies" && kind === "review" && original.review.status === "PUBLISHED") {
    return reviewResponse(await listReplies(id, new URL(request.url).searchParams, config.showDislikes));
  }
  if (method === "DELETE" && !action) {
    if (!hiringOrigin(request)) throw new ReviewError("Request origin is not allowed.", 403);
    const token = visitorToken(request);
    if (!token || original.item.tokenHash !== token) throw new ReviewError("Review or reply not found.", 404);
    await lockedFilm(filmId, async (tx) => {
      const { item } = await target(kind, id, tx);
      if (item.status === "DELETED") return;
      const data = { status: "DELETED" as const, deletedAt: new Date() };
      if (kind === "review") {
        await tx.review.update({ where: { id }, data: { ...data, deletedBy: "visitor", pinned: false } });
        await updateFilmRating(tx, filmId);
      } else {
        await tx.reply.update({ where: { id }, data });
        await syncReplyCount(tx, original.review.id);
      }
      await reviewLog(tx, kind, id, "visitor", "deleted");
    });
    return reviewResponse({ ok: true });
  }
  const body = await hiringJson(request);
  if ((method === "POST" && kind === "review" && action === "replies") || (method === "PATCH" && kind === "reply" && !action)) {
    const input = replyInput.parse(body);
    const access = await guardReviewWrite(request, "reply", input, true);
    return lockedFilm(filmId, async (tx) => {
      const settings = await reviewConfig(tx);
      const film = assertReviews(await tx.film.findUnique({ where: { id: filmId }, select: visibleFilmSelect }), settings, true);
      const { review, reply } = await target(kind, id, tx);
      if (review.status !== "PUBLISHED" || (reply && (reply.tokenHash !== access.tokenHash || !["PUBLISHED", "PENDING"].includes(reply.status)))) {
        throw new ReviewError("Reply not found.", 404);
      }
      const replyTo = input.replyToId
        ? await tx.reply.findFirst({ where: { id: input.replyToId, reviewId: review.id, status: "PUBLISHED" } }) : null;
      if (input.replyToId && !replyTo) throw new ReviewError("That reply is no longer available.", 404);
      const filtered = checkReviewContent(input.authorName, [input.body], settings);
      const status = moderationStatus(film, settings, filtered);
      const data = { status, authorName: input.authorName, body: input.body };
      const saved = reply ? await tx.reply.update({ where: { id }, data: { ...data, editedAt: new Date() } })
        : await tx.reply.create({ data: { ...data, reviewId: review.id, replyToId: replyTo?.id,
          tokenHash: access.tokenHash, ipHash: access.ipHash, networkKey: access.networkKey } });
      await syncReplyCount(tx, review.id);
      await reviewLog(tx, "reply", saved.id, "visitor", reply ? "edited" : "submitted");
      return reviewResponse(presentReply(saved, settings.showDislikes, replyTo?.authorName), reply ? 200 : 201);
    });
  }
  if (method !== "POST" || !["vote", "report"].includes(action)) throw new ReviewError("Not found.", 404);
  const vote = action === "vote" ? voteInput.parse(body) : null;
  const report = action === "report" ? reportInput.parse(body) : null;
  const access = await guardReviewWrite(request, vote ? "vote" : "report", report ?? {}, Boolean(report));
  const relation = kind === "review" ? { reviewId: id } : { replyId: id };
  return lockedFilm(filmId, async (tx) => {
    const settings = await reviewConfig(tx);
    assertReviews(await tx.film.findUnique({ where: { id: filmId }, select: visibleFilmSelect }), settings, Boolean(report));
    const { review, item } = await target(kind, id, tx);
    if (review.status !== "PUBLISHED" || item.status !== "PUBLISHED") throw new ReviewError("No longer available.", 404);
    if (vote) {
      const key = { kind, itemId: id, voterHash: access.tokenHash };
      if (vote.value) await tx.reviewVote.upsert({
        where: { kind_itemId_voterHash: key }, create: { ...key, ...relation, value: vote.value }, update: { value: vote.value },
      });
      else await tx.reviewVote.deleteMany({ where: key });
      const counts = await tx.reviewVote.groupBy({ by: ["value"], where: { kind, itemId: id }, _count: { _all: true } });
      const likeCount = counts.find(({ value }) => value === 1)?._count._all ?? 0;
      const dislikeCount = counts.find(({ value }) => value === -1)?._count._all ?? 0;
      if (kind === "review") await tx.review.update({ where: { id }, data: { likeCount, dislikeCount, score: wilson(likeCount, dislikeCount) } });
      else await tx.reply.update({ where: { id }, data: { likeCount, dislikeCount } });
      return reviewResponse({ likeCount, dislikeCount: settings.showDislikes ? dislikeCount : undefined, value: vote.value });
    }
    if (!report) throw new ReviewError("Not found.", 404);
    const where = { kind, itemId: id };
    if (await tx.reviewReport.findFirst({ where: { ...where, reporterHash: access.tokenHash } })) {
      throw new ReviewError("You already reported this item.", 409);
    }
    const submitted = await tx.reviewReport.create({ data: { ...where, ...relation, reason: report.reason, note: report.note || null,
      reporterHash: access.tokenHash, networkKey: access.networkKey } });
    const reporters = await tx.reviewReport.findMany({ where: { ...where, resolved: false }, select: { reporterHash: true, networkKey: true } });
    const reportCount = new Set(reporters.map(({ networkKey, reporterHash }) => networkKey ?? reporterHash)).size;
    const flagged = reportCount >= settings.autoHideReports && !(kind === "review" && review.keptAt);
    const data = { reportCount, status: flagged ? "FLAGGED" as const : undefined };
    if (kind === "review") {
      await tx.review.update({ where: { id }, data: { ...data, pinned: flagged ? false : undefined } });
      if (flagged) await updateFilmRating(tx, filmId);
    } else {
      await tx.reply.update({ where: { id }, data });
      if (flagged) await syncReplyCount(tx, review.id);
    }
    if (flagged) await reviewLog(tx, kind, id, "system", "auto_hidden");
    if (settings.reviewNotifyEmails.length) after(() => sendHiringEmail(settings.reviewNotifyEmails, "Framecrest review report",
      "A review or reply was reported. See Reviews → Reports in the admin panel.", "review-report-" + submitted.id));
    return reviewResponse({ ok: true, hidden: flagged });
  });
}
