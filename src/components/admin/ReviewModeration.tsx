"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AdminDialog } from "./AdminDialog";
import { useToast } from "./ToastProvider";
import { reportReasons, type reviewDefaults } from "@/lib/reviews-shared";
import type { adminReviewDetail, adminReviewList } from "@/lib/admin-reviews";

type List = Awaited<ReturnType<typeof adminReviewList>>;
type Detail = Awaited<ReturnType<typeof adminReviewDetail>>;
const root = "/api/admin/reviews";
const labels: Record<string, string> = { keep: "Keep", hide: "Hide", delete: "Delete", restore: "Restore", pin: "Pin", unpin: "Unpin", permanent: "Delete permanently" };
const button = "review-control";
const dateOnly = (date: Date) => new Date(date).toISOString().slice(0, 10);
const blocker = (id: string, kind: "review" | "reply", days: number | null) =>
  ({ url: "/api/admin/blocks", method: "POST", body: { id, kind, days }, message: "Visitor blocked." });

type Job = { url: string; method?: string; body?: unknown; message: string; undo?: Job };

async function put(job: Job) {
  const response = await fetch(job.url, { method: job.method ?? "PATCH",
    headers: { "Content-Type": "application/json" }, body: job.body ? JSON.stringify(job.body) : undefined });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Request failed.");
  return result as { failed?: string[] };
}

function useModeration() {
  const [confirm, setConfirm] = useState<{ title: string; job: Job } | null>(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const router = useRouter();
  async function run(job: Job) {
    if (busy) return false;
    setBusy(true);
    try {
      const outcome = await put(job);
      const failed = outcome.failed ?? [];
      router.refresh();
      window.dispatchEvent(new Event("admin:unread"));
      if (failed.length) toast(`${failed.length} selected items could not be changed.`, { kind: "error" });
      else toast(job.message, job.undo ? { duration: 8000, action: { label: "Undo", onClick: () => run(job.undo!) } } : {});
      return !failed.length;
    } catch (error) { toast((error as Error).message, { kind: "error" }); return false; }
    finally { setBusy(false); }
  }
  const dialog = <AdminDialog open={Boolean(confirm)} title={confirm?.title ?? "Confirm action"} onClose={() => !busy && setConfirm(null)}>
    <button className={button + " review-primary"} disabled={busy} onClick={async () => {
      if (confirm && await run(confirm.job)) setConfirm(null);
    }}>{busy ? "Working…" : "Confirm"}</button>
  </AdminDialog>;
  return { run, setConfirm, busy, dialog };
}

export function ReviewQueue({ data, filters }: { data: List; filters: Record<string, string> }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [drawer, setDrawer] = useState<string | null>(null);
  const actions = useModeration();
  const href = (changed: Record<string, string>) => "/adminframe/reviews?" + new URLSearchParams({ ...filters, ...changed });
  const choose = (ids: string[], action: string, title?: string) => {
    const bulk = ids.length !== 1;
    const url = root + (bulk ? "/bulk" : "/" + ids[0]);
    const payload = (next: string) => bulk ? { ids, action: next } : { action: next };
    const job = { url, body: payload(action), message: `${labels[action]} completed.`,
      undo: action === "delete" ? { url, body: payload("restore"), message: "Review restored." } : undefined };
    if (action === "delete") actions.setConfirm({ title: title ?? `Delete ${ids.length} selected reviews?`, job });
    else void actions.run(job);
  };
  const selectedRows = data.rows.filter(({ id }) => selected.includes(id));
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="giant text-5xl">Reviews</h1>
      <div className="flex gap-2"><Link className={button} href="/adminframe/reviews/reports">Reports</Link><Link className={button} href="/adminframe/settings/reviews">Settings</Link></div>
    </header>
    {data.spikes.map((alert) => <article key={alert.id} className="review-box flex flex-wrap items-center justify-between gap-3" role="status">
      <p><strong>{alert.filmTitle}</strong> · {alert.reason}</p>
      <button className={button} disabled={actions.busy} onClick={() => void actions.run({ url: root + "/spikes", body: { id: alert.id }, message: "Approval required for new reviews." })}>Require approval</button>
    </article>)}
    {data.replyQueue.length > 0 && <section className="review-box">
      <h2 className="font-bold">Replies awaiting moderation</h2>
      <ul>{data.replyQueue.map((reply) => <li key={reply.id}><Link className="inline-flex min-h-11 items-center underline" href={href({}).replace("/reviews?", "/reviews/" + reply.reviewId + "?") + "#" + reply.id}>{reply.authorName} · {reply.body.slice(0, 70)}</Link></li>)}</ul>
    </section>}
    <nav aria-label="Review status" className="flex flex-wrap gap-2">
      <Link aria-current={!filters.status ? "page" : undefined} className={button} href={href({ status: "", page: "" })}>All</Link>
      {(["PENDING", "FLAGGED", "PUBLISHED", "HIDDEN", "DELETED"] as const).map((status) => <Link key={status}
        className={button} aria-current={filters.status === status ? "page" : undefined}
        href={href({ status, page: "" })}>{status.toLowerCase()} ({data.tabs[status] ?? 0})</Link>)}
    </nav>
    <form className="review-box grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {filters.status && <input name="status" type="hidden" value={filters.status} />}
      <label>Search<input name="q" className="review-input" maxLength={100} defaultValue={filters.q} placeholder="Name or review text" /></label>
      <label>Film<select name="filmId" className="review-input" defaultValue={filters.filmId}><option value="">All films</option>{data.films.map((film) => <option key={film.id} value={film.id}>{film.title}</option>)}</select></label>
      <label>Stars<select name="stars" className="review-input" defaultValue={filters.stars}><option value="">All stars</option>{[5, 4, 3, 2, 1].map((star) => <option value={star} key={star}>{star}</option>)}</select></label>
      <label>Sort<select name="sort" className="review-input" defaultValue={filters.sort}><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="rating">Highest rating</option><option value="reports">Most reported</option></select></label>
      <label>Reports<select name="reported" className="review-input" defaultValue={filters.reported}><option value="">Any</option><option value="true">Reported</option><option value="false">No open reports</option></select></label>
      <label>Replies<select name="hasReplies" className="review-input" defaultValue={filters.hasReplies}><option value="">Any</option><option value="true">Has replies</option><option value="false">No replies</option></select></label>
      <label>From<input type="date" name="from" defaultValue={filters.from} className="review-input" /></label>
      <label>To<input type="date" name="to" defaultValue={filters.to} className="review-input" /></label>
      <button className={button}>Apply filters</button>
    </form>
    <p>{data.count} {data.count === 1 ? "review" : "reviews"}</p>
    {!!selectedRows.length && <div className="review-box flex flex-wrap items-center gap-2">
      <strong>{selectedRows.length} selected</strong>
      {["keep", "hide", "delete", "restore"].map((act) => <button className={button} disabled={actions.busy} key={act}
        onClick={() => choose(selectedRows.map(({ id }) => id), act)}>{labels[act]}</button>)}
    </div>}
    {!data.rows.length && <p className="review-box">No reviews match this view.</p>}
    {data.rows.length > 0 && <div className="review-surface">
      <div className="p-3"><label><input type="checkbox" checked={selectedRows.length === data.rows.length}
        onChange={(event) => setSelected(event.target.checked ? data.rows.map(({ id }) => id) : [])} /> Select all on this page</label></div>
      <ul>{data.rows.map((row) => <li key={row.id} className="grid gap-3 border-t-2 border-white p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 break-words">
          <label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" checked={selected.includes(row.id)}
            onChange={(event) => setSelected((old) => event.target.checked ? [...old, row.id] : old.filter((value) => value !== row.id))} />
            <span>{!row.read && <span className="text-red-bright">• New </span>}{row.authorName}</span></label>
          <p className="font-bold">{row.film.title} · {row.rating}/5 · {row.status.toLowerCase()}</p>
          <p>{row.spoiler && "[Spoiler] "}{row.title || row.body?.slice(0, 120) || "Star rating only"}</p>
          <p className="text-sm tabular-nums">{dateOnly(row.createdAt)} · {row.likeCount} likes · {row.dislikeCount} dislikes · {row.reportCount} open reports</p>
        </div>
        <div className="flex flex-wrap items-start gap-2 md:justify-end">
          <button className={button} onClick={() => setDrawer(row.id)}>Preview</button>
          <Link className={button} href={href({}).replace("/reviews?", "/reviews/" + row.id + "?")}>Open</Link>
          {(row.status === "DELETED" ? ["restore"] : ["keep", "hide", "delete", ...(row.status === "PUBLISHED" ? [row.pinned ? "unpin" : "pin"] : [])])
            .map((act) => <button className={button} key={act} disabled={actions.busy} onClick={() => choose([row.id], act, `Delete the review by ${row.authorName}?`)}>{labels[act]}</button>)}
        </div>
      </li>)}</ul>
    </div>}
    <div className="flex gap-2">{data.page > 1 && <Link className={button} href={href({ page: String(data.page - 1) })}>Previous page</Link>}
      {data.page * 25 < data.count && <Link className={button} href={href({ page: String(data.page + 1) })}>Next page</Link>}</div>
    <AdminDialog open={Boolean(drawer)} title="Review preview" sheet onClose={() => setDrawer(null)}>
      {drawer && <ReviewPreview key={drawer} id={drawer} href={href({}).replace("/reviews?", "/reviews/" + drawer + "?")} />}
    </AdminDialog>
    {actions.dialog}
  </div>;
}

function ReviewPreview({ id, href }: { id: string; href: string }) {
  const [state, setState] = useState<{ data?: Detail; error?: string }>({});
  useEffect(() => {
    void fetch(root + "/" + id, { cache: "no-store" }).then(async (response) => {
      if (response.ok) setState({ data: await response.json() });
      else setState({ error: "Could not load this review." });
    }).catch(() => setState({ error: "Could not load this review." }));
  }, [id]);
  return <div className="space-y-3">
    {state.error && <p role="alert">{state.error}</p>}
    {!state.error && !state.data && <p role="status">Loading review…</p>}
    {state.data && <><p><strong>{state.data.review.authorName}</strong> · {state.data.review.rating}/5</p>
      <p className="font-bold">{state.data.review.title}</p><p className="whitespace-pre-wrap break-words">{state.data.review.body}</p></>}
    <Link href={href} className={button}>Open moderation detail</Link>
  </div>;
}

export function ReviewDetail({ data, previous, next }: { data: Detail; previous?: string; next?: string }) {
  const { review, replies, reports, log } = data;
  const actions = useModeration();
  const [replyText, setReplyText] = useState("");
  const [days, setDays] = useState("7");
  const [replyToId, setReplyTo] = useState<string>();
  const search = useSearchParams().toString();
  const link = "/adminframe/reviews" + (search ? "?" + search : "");
  function moderate(action: string, id = review.id, reply = false) {
    const url = (reply ? "/api/admin/replies/" : root + "/") + id;
    const job = { url, body: { action }, message: `${labels[action]} completed.`,
      undo: action === "delete" ? { url, body: { action: "restore" }, message: "Review restored." } : undefined };
    if (["delete", "permanent", "hide"].includes(action)) actions.setConfirm({ title: `${labels[action]} this ${reply ? "reply" : "review"}?`, job });
    else void actions.run(job);
  }
  const reportItems = (items: Detail["reports"]) => items.map((report) => <li className="border-t border-white/35 py-2" key={report.id}>
    <p>{reportReasons[report.reason]} · {dateOnly(report.createdAt)} {report.resolved && " · Resolved"}</p>
    {report.note && <p className="whitespace-pre-wrap break-words">{report.note}</p>}
    {!report.resolved && <button className={button} disabled={actions.busy} onClick={() => void actions.run({ url: "/api/admin/reports/" + report.id, message: "Report resolved." })}>Resolve report</button>}
  </li>);
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await actions.run({ url: root + "/" + review.id + "/reply", method: "POST", body: { body: replyText, replyToId }, message: "Official reply posted." })) {
      setReplyText(""); setReplyTo(undefined);
    }
  }
  const block = (id: string, kind: "review" | "reply") => actions.setConfirm({ title: "Block this visitor?", job: blocker(id, kind, days === "permanent" ? null : Number(days)) });
  return <div className="space-y-5">
    <nav className="flex flex-wrap gap-3"><Link className={button} href={link}>← Reviews</Link>
      {previous && <Link className={button} href={`/adminframe/reviews/${previous}?${search}`}>Previous</Link>}
      {next && <Link className={button} href={`/adminframe/reviews/${next}?${search}`}>Next</Link>}</nav>
    <header><h1 className="giant text-4xl sm:text-5xl">{review.authorName}</h1><p>{review.film.title} · {review.rating}/5 · {review.status.toLowerCase()}{review.pinned && " · Pinned"}</p></header>
    <div className="flex flex-wrap items-center gap-2">
      {(review.status === "DELETED" ? ["restore", "permanent"] : ["keep", "hide", "delete", ...(review.status === "PUBLISHED" ? [review.pinned ? "unpin" : "pin"] : [])]).map((action) =>
        <button className={button} onClick={() => moderate(action)} disabled={actions.busy} key={action}>{labels[action]}</button>)}
      <label>Block for <select value={days} className={button} onChange={(event) => setDays(event.target.value)}>
        <option value="1">24 hours</option><option value="7">7 days</option><option value="30">30 days</option><option value="permanent">Permanently</option></select></label>
      <button className={button} disabled={actions.busy} onClick={() => block(review.id, "review")}>Block visitor</button>
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      <article className="review-box space-y-3"><h2 className="font-bold">Review</h2>
        <p>{dateOnly(new Date(review.createdAt))}{review.editedAt && " · Edited " + dateOnly(new Date(review.editedAt))}{review.spoiler && " · Spoiler"}</p>
        <p>{review.likeCount} likes · {review.dislikeCount} dislikes</p><p className="font-bold">{review.title}</p>
        <p className="whitespace-pre-wrap">{review.body || "Star rating only"}</p>
        <ul>{review.people.map((person) => <li key={person.personId}>{person.name} · {person.rating}/5 {person.comment && " · " + person.comment}</li>)}</ul>
      </article>
      <section className="review-box"><h2 className="mb-3 font-bold">Reports</h2>{reports.length ? <ul>{reportItems(reports)}</ul> : <p>No reports.</p>}</section>
    </div>
    <section className="review-box space-y-4"><h2 className="font-bold">Replies</h2>
      {replies.map((reply) => <article key={reply.id} id={reply.id} className="border-t-2 border-white/50 py-3">
        <p><strong>{reply.authorName}</strong>{reply.isOfficial && " · Official"} · {reply.status.toLowerCase()} · {dateOnly(new Date(reply.createdAt))}</p>
        <p className="my-2 whitespace-pre-wrap break-words">{reply.body}</p>
        <p>{reply.likeCount} likes · {reply.dislikeCount} dislikes</p>
        <div className="my-2 flex flex-wrap gap-2">
          {(reply.status === "DELETED" ? ["restore"] : ["keep", "hide", "delete"]).map((action) => <button key={action} className={button} disabled={actions.busy} onClick={() => moderate(action, reply.id, true)}>{labels[action]}</button>)}
          {!reply.isOfficial && <button className={button} onClick={() => block(reply.id, "reply")}>Block visitor</button>}
          {reply.status === "PUBLISHED" && <a className={button} href="#official-reply" onClick={() => setReplyTo(reply.id)}>Reply as Studio</a>}
        </div>
        <ul>{reportItems(reply.reports)}</ul>
      </article>)}
      <form id="official-reply" className="space-y-3" onSubmit={send}>
        <label>Reply as Studio {replyToId && "to " + replies.find(({ id }) => id === replyToId)?.authorName}
          <textarea className="review-input" maxLength={500} required value={replyText} onChange={(event) => setReplyText(event.target.value)} />
        </label>
        <button className={button + " review-primary"} disabled={actions.busy}>Post official reply</button>
        {replyToId && <button type="button" className={button} onClick={() => setReplyTo(undefined)}>Reply to review instead</button>}
      </form>
    </section>
    <section className="review-box"><h2 className="mb-2 font-bold">Audit log</h2>
      {log.map((item) => <p key={item.id}>{new Date(item.createdAt).toISOString().replace("T", " ").slice(0, 16)} UTC · {item.actor} · {item.action.replaceAll("_", " ")} {item.note}</p>)}</section>
    {actions.dialog}
  </div>;
}

type ReviewSettings = typeof reviewDefaults;
export function ReviewSettingsForm({ settings }: { settings: ReviewSettings }) {
  const actions = useModeration();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const lines = (name: string) => String(form.get(name) ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    await actions.run({ url: "/api/admin/review-settings", method: "PUT", message: "Review settings saved.", body: {
      ...settings, reviewsEnabled: form.has("reviewsEnabled"), showDislikes: form.has("showDislikes"), allowLinks: form.has("allowLinks"),
      defaultModeration: form.get("defaultModeration"), minRatingsToShow: Number(form.get("minRatingsToShow")),
      autoHideReports: Number(form.get("autoHideReports")), deletedRetentionDays: Number(form.get("deletedRetentionDays")),
      studioName: form.get("studioName"), guidelinesText: form.get("guidelinesText"),
      blockedWords: lines("blockedWords"), reservedNames: lines("reservedNames"), reviewNotifyEmails: lines("reviewNotifyEmails"),
      rateLimits: Object.fromEntries(Object.keys(settings.rateLimits).map((key) => [key, Number(form.get(key))])),
    } });
  }
  return <form onSubmit={submit} className="review-box space-y-5">
    <div className="flex flex-wrap gap-4">
      {(["reviewsEnabled", "showDislikes", "allowLinks"] as const).map((key) => <label key={key}>
        <input type="checkbox" name={key} defaultChecked={settings[key]} /> {({ reviewsEnabled: "Enable reviews", showDislikes: "Show dislike counts", allowLinks: "Allow links in plain text" })[key]}</label>)}
    </div>
    <label className="block">Default moderation<select name="defaultModeration" defaultValue={settings.defaultModeration} className="review-input">
      <option value="OPEN">Publish immediately</option><option value="APPROVE">Approve first</option>
    </select></label>
    <div className="grid gap-3 sm:grid-cols-3">
      {([["minRatingsToShow", "Minimum ratings", 100], ["autoHideReports", "Auto-hide after reports", 100], ["deletedRetentionDays", "Deleted retention (days)", 180]] as const).map(([key, label, max]) =>
        <label key={key}>{label}<input type="number" min={1} max={max} required name={key} defaultValue={settings[key]} className="review-input" /></label>)}
    </div>
    <fieldset><legend className="font-bold">Rate limits</legend><div className="grid gap-3 sm:grid-cols-4">
      {([["review", "Reviews per day", 100], ["reply", "Replies per hour", 300], ["vote", "Votes per hour", 500], ["report", "Reports per hour", 200]] as const)
        .map(([key, label, max]) => <label key={key}>{label}<input className="review-input" type="number" min={1} max={max} required name={key} defaultValue={settings.rateLimits[key]} /></label>)}
    </div></fieldset>
    <label className="block">Official reply name<input name="studioName" defaultValue={settings.studioName} minLength={2} maxLength={40} required className="review-input" /></label>
    {([["blockedWords", "Blocked words"], ["reservedNames", "Reserved names"], ["reviewNotifyEmails", "Notification email addresses"]] as const).map(([key, label]) =>
      <label className="block" key={key}>{label} (one per line)<textarea rows={3} name={key} defaultValue={settings[key].join("\n")} className="review-input" /></label>)}
    <label className="block">Review guidelines<textarea rows={4} name="guidelinesText" minLength={20} maxLength={2500} required defaultValue={settings.guidelinesText} className="review-input" /></label>
    <button className={button + " review-primary"} disabled={actions.busy}>{actions.busy ? "Saving…" : "Save settings"}</button>
  </form>;
}

export function ReportsQueue({ reports, blocks }: {
  reports: { id: string; reason: keyof typeof reportReasons; note: string | null; reviewId: string | null; reply: { reviewId: string } | null }[];
  blocks: { id: string; kind: string; expiresAt: Date | null }[];
}) {
  const actions = useModeration();
  return <div className="space-y-5">
    <Link href="/adminframe/reviews" className={button}>← Reviews</Link>
    <h1 className="giant text-5xl">Reports and blocks</h1>
    <section className="review-box"><h2 className="font-bold">Open reports</h2>
      {!reports.length && <p>No open reports.</p>}
      {reports.map((report) => <article key={report.id} className="space-y-2 border-t border-white/35 py-3">
        <p>{reportReasons[report.reason]}</p><p className="whitespace-pre-wrap">{report.note}</p>
        <div className="flex flex-wrap gap-2"><Link className={button} href={"/adminframe/reviews/" + (report.reviewId ?? report.reply?.reviewId)}>Open review</Link>
          <button className={button} disabled={actions.busy} onClick={() => void actions.run({ url: "/api/admin/reports/" + report.id, message: "Report resolved." })}>Resolve</button></div>
      </article>)}
    </section>
    <section className="review-box"><h2 className="font-bold">Active visitor blocks</h2>
      {!blocks.length && <p>No active visitor blocks.</p>}
      {blocks.map((block) => <div key={block.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-white/35 py-2">
        <p>{block.kind === "ip" ? "Network" : "Browser"} · {block.expiresAt ? "Through " + dateOnly(block.expiresAt) : "Permanent"}</p>
        <button className={button} disabled={actions.busy} onClick={() => void actions.run({ url: "/api/admin/blocks/" + block.id, method: "DELETE", message: "Block removed." })}>Remove block</button>
      </div>)}
    </section>
  </div>;
}
