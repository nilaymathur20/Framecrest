"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AdminDialog } from "./admin/AdminDialog";
import { HiringTurnstile } from "./HiringTurnstile";
import { track } from "./track";
import { personLabels, reportReasons, type PublicReply, type PublicReview, type ReviewSummary } from "@/lib/reviews-shared";

const storageKey = "framecrest-review-token";
const nameKey = "framecrest-review-name";
type Page<T> = { items: T[]; cursor: string | null };
type Mine = { review: PublicReview | null; votes: Record<string, number>; replies: string[] };
const noMine: Mine = { review: null, votes: {}, replies: [] };
const emptyPage = { items: [], cursor: null };
let identityRequest: Promise<string> | undefined;
const readLocal = (key: string) => { try { return localStorage.getItem(key) ?? ""; } catch { return ""; } };
function saveLocal(key: string, value: string) { try { localStorage.setItem(key, value); } catch {} }
let sessionToken = "";

async function json<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...options });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || "Something went wrong. Try again."), { fields: data.fields });
  return data;
}
async function identity() {
  const stored = readLocal(storageKey) || sessionToken;
  if (stored) return stored;
  identityRequest ??= json<{ token: string }>("/api/reviews/identity", { method: "POST" }).then(({ token }) => {
    sessionToken = token;
    saveLocal(storageKey, token);
    return token;
  }).finally(() => { identityRequest = undefined; });
  return identityRequest;
}
async function write<T>(url: string, method: string, data?: unknown) {
  return json<T>(url, { method, headers: { "Content-Type": "application/json", "X-Review-Token": await identity() },
    body: data === undefined ? undefined : JSON.stringify(data) });
}

function Stars({ rating }: { rating: number }) {
  return <span role="img" aria-label={`${rating} out of 5 stars`} className="review-stars">{[1, 2, 3, 4, 5].map((star) => star <= rating ? "★" : "☆").join("")}</span>;
}
function StarInput({ name, label, value, onChange, optional }: {
  name: string; label: string; value: number; onChange: (value: number) => void; optional?: boolean;
}) {
  return <fieldset><legend>{label}</legend><div className="flex flex-wrap items-center gap-1">
    {[1, 2, 3, 4, 5].map((star) => <label key={star} className="review-star-option">
      <input className="sr-only" type="radio" name={name} checked={value === star} onChange={() => onChange(star)} required={!optional} aria-label={`${star} out of 5 stars`} />
      <span aria-hidden="true">{star <= value ? "★" : "☆"}</span>
    </label>)}
    {optional && value > 0 && <button type="button" onClick={() => onChange(0)} className="review-control">Clear</button>}
  </div></fieldset>;
}

type Composer = { kind: "review"; item?: PublicReview } | { kind: "reply"; root: string; item?: PublicReply; to?: PublicReply }
  | { kind: "report"; target: string; type: "reviews" | "replies" };

export function FilmReviews({ slug, initial }: { slug: string; initial: ReviewSummary }) {
  const base = "/api/films/" + encodeURIComponent(slug) + "/reviews";
  const [summary, setSummary] = useState(initial);
  const [mine, setMine] = useState(noMine);
  const [rows, setRows] = useState<Page<PublicReview>>(emptyPage);
  const [sort, setSort] = useState("top");
  const [stars, setStars] = useState("");
  const [loading, setLoading] = useState(initial.available);
  const [threadError, setThreadError] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [composer, setComposer] = useState<Composer | null>(null);
  const [threads, setThreads] = useState<Record<string, Page<PublicReply>>>({});
  const [openThreads, setOpenThreads] = useState<Record<string, boolean>>({});
  const [pendingVotes, setPendingVotes] = useState<Record<string, boolean>>({});
  const [removeTarget, setRemoveTarget] = useState<{ id: string; reply: boolean } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [refresh, setRefresh] = useState(0);

  const [clock] = useState(() => Date.now());
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const token = readLocal(storageKey) || sessionToken;
    if (token) void json<Mine>(base + "/mine", { signal, headers: { "X-Review-Token": token } })
      .then((data) => { if (!signal.aborted) setMine(data); }).catch(() => {});
    void json<ReviewSummary>(base + "/summary", { signal })
      .then((data) => { if (!signal.aborted) setSummary(data); }).catch(() => {});
    return () => controller.abort();
  }, [base, refresh]);

  useEffect(() => {
    if (!summary.available) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ sort, stars });
    void json<Page<PublicReview>>(base + "?" + query, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setRows(data);
    }).catch((problem: Error) => {
      if (!controller.signal.aborted) setError(problem.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [base, sort, stars, summary.available, refresh]);

  useEffect(() => {
    if (!initial.writable || new URLSearchParams(location.search).get("review") !== "1") return;
    const controller = new AbortController();
    const token = readLocal(storageKey) || sessionToken;
    const current = token
      ? json<Mine>(base + "/mine", { signal: controller.signal, headers: { "X-Review-Token": token } })
      : Promise.resolve(noMine);
    void current.then(({ review }) => {
      if (!controller.signal.aborted && !review) { setComposer({ kind: "review" }); track("review_start", slug); }
    }).catch(() => {});
    return () => controller.abort();
  }, [base, initial.writable, slug]);

  async function moreReviews() {
    if (!rows.cursor || loading) return;
    setLoading(true);
    const query = new URLSearchParams({ sort, stars, cursor: rows.cursor });
    try {
      const page = await json<Page<PublicReview>>(base + "?" + query);
      setRows((old) => ({ items: [...old.items, ...page.items.filter((item) => !old.items.some(({ id }) => id === item.id))], cursor: page.cursor }));
    } catch (problem) { setError((problem as Error).message); }
    finally { setLoading(false); }
  }

  async function thread(id: string, more = false) {
    setThreadError((old) => ({ ...old, [id]: "" }));
    try {
      const cursor = more ? threads[id]?.cursor : null;
      const page = await json<Page<PublicReply>>(`/api/reviews/${id}/replies${cursor ? "?cursor=" + cursor : ""}`);
      setThreads((old) => ({ ...old, [id]: { ...page, items: more ? [...(old[id]?.items ?? []), ...page.items] : page.items } }));
    } catch (problem) { setThreadError((old) => ({ ...old, [id]: (problem as Error).message })); }
  }

  function updateCounts(id: string, counts: { likeCount: number; dislikeCount?: number }) {
    setRows((page) => ({ ...page, items: page.items.map((row) => row.id === id ? { ...row, ...counts } : row) }));
    setThreads((pages) => Object.fromEntries(Object.entries(pages).map(([root, page]) => [root, {
      ...page, items: page.items.map((row) => row.id === id ? { ...row, ...counts } : row),
    }])));
  }

  async function vote(row: PublicReview | PublicReply, kind: "reviews" | "replies", choice: number) {
    if (pendingVotes[row.id]) return;
    const prior = mine.votes[row.id] ?? 0;
    const value = prior === choice ? 0 : choice;
    const original = { likeCount: row.likeCount, dislikeCount: row.dislikeCount };
    function record(next: number) { setMine((old) => ({ ...old, votes: { ...old.votes, [row.id]: next } })); }
    record(value);
    updateCounts(row.id, {
      likeCount: original.likeCount + Number(value === 1) - Number(prior === 1),
      dislikeCount: original.dislikeCount === undefined ? undefined : original.dislikeCount + Number(value === -1) - Number(prior === -1),
    });
    setPendingVotes((old) => ({ ...old, [row.id]: true }));
    try {
      updateCounts(row.id, await write(`/api/${kind}/${row.id}/vote`, "POST", { value }));
      setNotice(value === 0 ? "Vote removed." : "Vote saved.");
    } catch (problem) {
      record(prior);
      updateCounts(row.id, original);
      setError((problem as Error).message);
    } finally { setPendingVotes((old) => ({ ...old, [row.id]: false })); }
  }

  async function remove() {
    if (!removeTarget || removing) return;
    setRemoving(true);
    try {
      await write(`/api/${removeTarget.reply ? "replies" : "reviews"}/${removeTarget.id}`, "DELETE");
      setNotice(removeTarget.reply ? "Reply deleted." : "Review deleted.");
      if (removeTarget.reply) setThreads((pages) => Object.fromEntries(Object.entries(pages)
        .map(([key, page]) => [key, { ...page, items: page.items.filter(({ id }) => id !== removeTarget.id) }])));
      setRemoveTarget(null);
      setRefresh((count) => count + 1);
    } catch (problem) { setError((problem as Error).message); setRemoveTarget(null); }
    finally { setRemoving(false); }
  }

  const start = (item?: PublicReview) => { setComposer({ kind: "review", item }); track("review_start", slug); };
  if (!summary.available) return <section id="reviews" className="review-surface p-5"><h2 className="giant text-4xl">Reviews</h2><p className="mt-4">{summary.message}</p></section>;
  const own = mine.review;

  function controls(row: PublicReview | PublicReply, kind: "reviews" | "replies") {
    const selected = mine.votes[row.id] ?? 0;
    return <>
      {([1, -1] as const).map((value) => <button type="button" key={value} aria-pressed={selected === value}
        disabled={pendingVotes[row.id]} className="review-control" onClick={() => void vote(row, kind, value)}>
        {value === 1 ? "Like " + row.likeCount : "Dislike" + (row.dislikeCount === undefined ? "" : " " + row.dislikeCount)}
      </button>)}
      {summary.writable && <button className="review-control" type="button" onClick={() => setComposer({ kind: "report", target: row.id, type: kind })}>Report</button>}
    </>;
  }

  return <section id="reviews" className="review-surface space-y-5 p-4 sm:p-7" aria-labelledby="reviews-title">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <h2 id="reviews-title" className="giant text-4xl sm:text-6xl">Reviews</h2>
      {summary.writable && !own && <button className="review-control review-primary" onClick={() => start()}>Write a review</button>}
    </div>
    {summary.message && <p>{summary.message}</p>}
    <div className="grid gap-5 md:grid-cols-2">
      <div className="review-box space-y-2">
        <p className="text-xl font-bold tabular-nums">{summary.average === null ? "Not enough ratings yet." : <>{summary.average.toFixed(1)} / 5</>}</p>
        <p>{summary.count} {summary.count === 1 ? "rating" : "ratings"}</p>
        {[5, 4, 3, 2, 1].map((star) => <div className="grid grid-cols-[3rem_1fr_3rem] items-center gap-2 tabular-nums" key={star}>
          <span>{star} ★</span><meter min={0} max={Math.max(1, summary.count)} value={summary.distribution[star] ?? 0}
            aria-label={`${star}-star ratings`} className="w-full" /><span>{summary.distribution[star] ?? 0}</span>
        </div>)}
      </div>
      {summary.people.some((person) => person.count > 0) && <div className="review-box">
        <h3 className="mb-2 font-bold">Ratings by person</h3>
        <ul className="space-y-2">{summary.people.filter((person) => person.count > 0).map((person) =>
          <li key={person.id}><strong>{person.name}</strong> · {personLabels[person.role]} · {person.average?.toFixed(1)} / 5 ({person.count})</li>)}</ul>
      </div>}
    </div>
    <p role="status">{notice}</p>
    {error && <p role="alert" className="field-error">{error} <button onClick={() => { setError(""); setRefresh((count) => count + 1); }}>Retry</button></p>}
    {own && <div className="review-box">
      <strong>Your review · {own.status === "PUBLISHED" ? "Published" : own.status === "HIDDEN" ? "Hidden" : own.status === "DELETED" ? "Deleted" : "Awaiting moderation"}</strong>
      <div className="mt-2 flex flex-wrap gap-2">
        {summary.writable && own.status !== "HIDDEN" && own.status !== "DELETED" && <button className="review-control" onClick={() => start(own)}>Edit your review</button>}
        {own.status !== "DELETED" && <button className="review-control" onClick={() => setRemoveTarget({ id: own.id, reply: false })}>Delete your review</button>}
      </div>
    </div>}
    <div className="flex flex-wrap gap-4">
      <label>Sort <select className="review-control" value={sort} onChange={(event) => { setLoading(true); setRows(emptyPage); setSort(event.target.value); }}>
        <option value="top">Top</option><option value="newest">Newest</option><option value="highest">Highest rating</option><option value="lowest">Lowest rating</option>
      </select></label>
      <label>Rating <select className="review-control" value={stars} onChange={(event) => { setLoading(true); setRows(emptyPage); setStars(event.target.value); }}>
        <option value="">All stars</option>{[5, 4, 3, 2, 1].map((star) => <option key={star} value={star}>{star} {star === 1 ? "star" : "stars"}</option>)}
      </select></label>
    </div>
    {loading && !rows.items.length && <div className="review-skeleton" role="status"><span className="sr-only">Loading reviews…</span></div>}
    {!loading && !error && !rows.items.length && <p>{stars ? "No reviews match this rating." : "No reviews yet. Be the first."}</p>}
    <div className="space-y-4">{rows.items.map((row) => <article className="review-box space-y-3" key={row.id}>
      {row.pinned && <p className="review-stamp">Pinned</p>}
      <header className="flex flex-wrap items-center gap-2">
        <span className="review-avatar" aria-hidden="true">{row.authorName.trim().slice(0, 1).toUpperCase()}</span>
        <strong>{row.authorName}</strong><Stars rating={row.rating} /><ReviewDate date={row.createdAt} now={clock} />
        {row.editedAt && <span>Edited</span>}
      </header>
      <ReviewText review={row} />
      <div className="flex flex-wrap gap-2">
        {controls(row, "reviews")}
        {summary.writable && <button className="review-control" onClick={() => setComposer({ kind: "reply", root: row.id })}>Reply</button>}
        {row.replyCount > 0 && <button className="review-control" aria-expanded={Boolean(openThreads[row.id])} onClick={() => {
          setOpenThreads((old) => ({ ...old, [row.id]: !old[row.id] })); if (!openThreads[row.id]) void thread(row.id);
        }}>{openThreads[row.id] ? "Hide replies" : `View ${row.replyCount} ${row.replyCount === 1 ? "reply" : "replies"}`}</button>}
      </div>
      {openThreads[row.id] && <div className="space-y-3 border-l-2 border-white/40 pl-3">
        {threadError[row.id] ? <p role="alert">{threadError[row.id]} <button className="review-control" onClick={() => void thread(row.id)}>Retry</button></p>
          : !threads[row.id] && <p role="status">Loading replies…</p>}
        {threads[row.id]?.items.map((reply) => <article key={reply.id} className="border-b border-white/30 py-2">
          <p><strong>{reply.authorName}</strong> {reply.isOfficial && <span className="review-stamp">Official</span>} · <ReviewDate date={reply.createdAt} now={clock} /> {reply.editedAt && " · Edited"}</p>
          <p className="my-2 whitespace-pre-wrap break-words">{reply.replyToName && <strong>@{reply.replyToName} </strong>}{reply.body}</p>
          <div className="flex flex-wrap gap-2">{controls(reply, "replies")}
            {summary.writable && <button className="review-control" onClick={() => setComposer({ kind: "reply", root: row.id, to: reply })}>Reply</button>}
            {mine.replies.includes(reply.id) && <>
              {summary.writable && <button className="review-control" onClick={() => setComposer({ kind: "reply", root: row.id, item: reply })}>Edit reply</button>}
              <button className="review-control" onClick={() => setRemoveTarget({ id: reply.id, reply: true })}>Delete reply</button>
            </>}
          </div>
        </article>)}
        {threads[row.id]?.cursor && <button className="review-control" onClick={() => void thread(row.id, true)}>Load more replies</button>}
      </div>}
    </article>)}</div>
    {rows.cursor && <button className="review-control" disabled={loading} onClick={() => void moreReviews()}>{loading ? "Loading…" : "Load more reviews"}</button>}
    {composer && <ReviewComposer mode={composer} base={base} summary={summary} close={() => setComposer(null)} done={(message, root) => {
      if (composer.kind === "review") track("review_submit", slug);
      setComposer(null);
      setNotice(message);
      setError("");
      setRefresh((count) => count + 1);
      if (root) { setOpenThreads((old) => ({ ...old, [root]: true })); void thread(root); }
    }} />}
    <AdminDialog open={removeTarget !== null} title={removeTarget?.reply ? "Delete your reply?" : "Delete your review?"} onClose={() => !removing && setRemoveTarget(null)}>
      <p className="mb-4">It will be removed from the film page.</p>
      <button className="review-control review-primary" disabled={removing} onClick={() => void remove()}>{removing ? "Deleting…" : "Confirm delete"}</button>
    </AdminDialog>
  </section>;
}

function ReviewDate({ date, now }: { date: string; now: number }) {
  const days = Math.floor((now - Date.parse(date)) / 86400000);
  const exact = date.slice(0, 10);
  return <time dateTime={date} title={exact}>{days < 1 ? "Today" : days === 1 ? "Yesterday" : days < 30 ? `${days} days ago` : exact}</time>;
}

function ReviewText({ review }: { review: PublicReview }) {
  const [shown, setShown] = useState(false);
  const [expanded, setExpanded] = useState(false);
  if (review.spoiler && !shown) return <div className="flex flex-wrap items-center gap-2">
    <span className="review-stamp">Spoiler</span><button className="review-control" onClick={() => setShown(true)}>Show spoiler</button>
  </div>;
  return <div className="space-y-2">
    {review.spoiler && <button className="review-control" onClick={() => setShown(false)}>Hide spoiler</button>}
    {review.title && <h3 className="font-bold">{review.title}</h3>}
    {review.body && <p className={`whitespace-pre-wrap break-words ${!expanded && review.body.length > 220 ? "line-clamp-5" : ""}`}>{review.body}</p>}
    {(review.body?.length ?? 0) > 220 && <button className="review-control" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Read less" : "Read more"}</button>}
    {review.people.length > 0 && <ul className="flex flex-wrap gap-2">{review.people.map((person) =>
      <li className="border border-white/40 p-2" key={person.personId}>{person.name} <Stars rating={person.rating} />{person.comment && <p className="whitespace-pre-wrap break-words">{person.comment}</p>}</li>)}</ul>}
  </div>;
}

function ReviewComposer({ mode, summary, base, close, done }: {
  mode: Composer; summary: ReviewSummary; base: string; close: () => void; done: (notice: string, root?: string) => void;
}) {
  const review = mode.kind === "review" ? mode.item : undefined;
  const reply = mode.kind === "reply" ? mode.item : undefined;
  const [name, setName] = useState(() => review?.authorName ?? reply?.authorName ?? readLocal(nameKey));
  const [rating, setRating] = useState(review?.rating ?? 0);
  const [body, setBody] = useState(review?.body ?? reply?.body ?? "");
  const [people, setPeople] = useState<Record<string, { rating: number; comment: string }>>(() => Object.fromEntries(
    (review?.people ?? []).map(({ personId, rating, comment }) => [personId, { rating, comment: comment ?? "" }])));
  const [token, setToken] = useState("");
  const [proofKey, setProofKey] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    setFields({});
    const proof = { company: String(data.get("company") ?? ""), token };
    try {
      if (mode.kind === "report") {
        await write(`/api/${mode.type}/${mode.target}/report`, "POST", {
          ...proof, reason: data.get("reason"), note: data.get("note"),
        });
        done("Report submitted. The studio will review it.");
      } else if (mode.kind === "review") {
        const result = await write<PublicReview>(review ? "/api/reviews/" + review.id : base, review ? "PATCH" : "POST", {
          ...proof, rating, authorName: name, body, title: data.get("title"), spoiler: data.get("spoiler") === "on",
          guidelines: data.get("guidelines") === "on", people: Object.entries(people)
            .filter(([, person]) => person.rating > 0).map(([personId, person]) => ({ personId, ...person })),
        });
        saveLocal(nameKey, name);
        done(result.status === "PUBLISHED" ? review ? "Review updated." : "Thanks, your review is live!" : "Thanks! Your review will appear after moderation.");
      } else {
        const result = await write<PublicReply>(reply ? "/api/replies/" + reply.id : `/api/reviews/${mode.root}/replies`, reply ? "PATCH" : "POST", {
          ...proof, authorName: name, body, replyToId: mode.to?.id,
        });
        saveLocal(nameKey, name);
        done(result.status === "PUBLISHED" ? "Reply saved." : "Your reply is awaiting moderation.", mode.root);
      }
    } catch (problem) {
      setError((problem as Error).message);
      setFields((problem as Error & { fields?: Record<string, string> }).fields ?? {});
      setToken("");
      setProofKey((value) => value + 1);
    } finally { setPending(false); }
  }
  return <AdminDialog open title={mode.kind === "report" ? "Report an item" : mode.kind === "review" ? review ? "Edit review" : "Write a review" : reply ? "Edit reply" : "Write a reply"}
    onClose={() => !pending && close()} sheet>
    <form onSubmit={submit} className="review-form space-y-4">
      {error && <p className="field-error" role="alert">{error}</p>}
      {mode.kind === "report" ? <>
        <label>Reason<select name="reason" required defaultValue="" className="review-input"><option value="" disabled>Choose a reason</option>
          {Object.entries(reportReasons).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
        <label>Note<textarea name="note" maxLength={300} className="review-input" /></label>
      </> : <>
        {mode.kind === "review" && <>
          <StarInput name="film-rating" label="Overall rating" value={rating} onChange={setRating} />
          <label>Review title (optional)<input name="title" className="review-input" maxLength={80} defaultValue={review?.title ?? ""} /></label>
        </>}
        {mode.kind === "reply" && mode.to && <p>Replying to {mode.to.authorName}</p>}
        <label>{mode.kind === "review" ? "Your review (optional)" : "Your reply"}
          <textarea name="body" required={mode.kind === "reply"} minLength={mode.kind === "review" ? 20 : undefined} rows={4}
            className="review-input" maxLength={mode.kind === "review" ? 2000 : 500} value={body} onChange={(event) => setBody(event.target.value)}
            aria-invalid={Boolean(fields.body)} />
          <span>{body.length} / {mode.kind === "review" ? 2000 : 500}</span>
        </label>
        {mode.kind === "review" && <>
          <label><input type="checkbox" name="spoiler" defaultChecked={review?.spoiler} /> Contains spoilers</label>
          {summary.people.length > 0 && <details className="review-box"><summary>Rate the people (optional)</summary>
            {summary.people.map(({ id, name: personName, role }) => <div key={id} className="my-3">
              <StarInput name={"person-" + id} label={`${personLabels[role]} · ${personName}`} value={people[id]?.rating ?? 0} optional
                onChange={(value) => setPeople((previous) => ({ ...previous, [id]: { rating: value, comment: previous[id]?.comment ?? "" } }))} />
              {Boolean(people[id]?.rating) && <label>Comment (optional)<input className="review-input" maxLength={200} value={people[id]?.comment ?? ""}
                onChange={(event) => setPeople((previous) => ({ ...previous, [id]: { ...previous[id], comment: event.target.value } }))} /></label>}
            </div>)}</details>}
        </>}
        <label>Public name<input className="review-input" name="authorName" value={name} onChange={(event) => setName(event.target.value)}
          required minLength={2} maxLength={40} aria-invalid={Boolean(fields.authorName)} /></label>
        {mode.kind === "review" && <>
          <details className="review-box"><summary>Review guidelines</summary><p className="mt-2">{summary.guidelines}</p></details>
          <label><input type="checkbox" name="guidelines" defaultChecked={Boolean(review)} required /> I agree to the review guidelines</label>
        </>}
        <p className="text-sm">Your name appears publicly. This browser stores a random ID so you can manage your posts and votes. <a className="underline" href="/contact#contact">Request removal</a>.</p>
      </>}
      <div className="hidden" aria-hidden="true"><label>Company<input name="company" autoComplete="off" tabIndex={-1} /></label></div>
      {summary.siteKey && <HiringTurnstile key={proofKey} siteKey={summary.siteKey} action="reviews" onToken={setToken} />}
      <button className="review-control review-primary" disabled={pending || Boolean(summary.siteKey && !token)} type="submit">
        {pending ? "Sending…" : mode.kind === "report" ? "Send report" : "Save " + mode.kind}
      </button>
    </form>
  </AdminDialog>;
}
