"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { applicationStatuses, statusLabel, type HiringStatus } from "@/lib/hiring-shared";
import { AdminDialog } from "./AdminDialog";
import { useToast } from "./ToastProvider";

export function ApplicationReviewForm({ id, refNumber, status, rating, assignedTo, tags, reviewers, notes, listUrl }: {
  id: string; refNumber: string; status: HiringStatus; rating: number | null; assignedTo: string | null; tags: string[];
  reviewers: string[]; notes: { id: string; body: string; author: string; createdAt: string }[]; listUrl: string;
}) {
  const { toast } = useToast();
  const router = useRouter();
  const [reviewer, setReviewer] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState("");
  const path = "/api/admin/applications/" + id;

  async function send(method: string, suffix: string, success: string, payload?: object) {
    setBusy(true);
    setProblem("");
    try {
      const response = await fetch(path + suffix, { method, headers: { "Content-Type": "application/json" },
        body: payload ? JSON.stringify(payload) : undefined });
      const data = await response.json();
      if (!response.ok) throw Error(Object.values(data.details ?? {}).join(". ") || data.error || "Could not save your review");
      toast(success);
      window.dispatchEvent(new Event("admin:unread"));
      if (method === "DELETE" && !suffix) router.push(listUrl);
      router.refresh();
      return true;
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Could not make the change. Try again.");
      return false;
    } finally { setBusy(false); }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void send("PATCH", "", "Review saved", {
      status: form.get("status"), rating: Number(form.get("rating")) || null, assignedTo: form.get("assignedTo") || null,
      tags: String(form.get("tags")).split(",").map((tag) => tag.trim()).filter(Boolean), reviewer: reviewer || undefined,
    });
  }

  return (
    <aside className="admin-panel grid min-w-0 gap-4 self-start p-4">
      <h2 className="text-xl font-semibold">Review</h2>
      {problem && <p className="field-error" role="alert">{problem}</p>}
      {reviewers.length > 0 && <label className="grid gap-1 text-sm">Reviewing as<select className="admin-input" value={reviewer} onChange={(event) => setReviewer(event.target.value)}>
        <option value="">Signed-in account</option>{reviewers.map((name) => <option key={name}>{name}</option>)}
      </select></label>}
      <form onSubmit={save} className="grid gap-3" key={JSON.stringify([status, rating, assignedTo, tags])}>
        <label className="grid gap-1 text-sm">Status<select name="status" className="admin-input" defaultValue={status}>
          {applicationStatuses.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}
        </select></label>
        <label className="grid gap-1 text-sm">Rating<select name="rating" className="admin-input" defaultValue={rating ?? ""}>
          <option value="">Unrated</option>{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value} / 5</option>)}
        </select></label>
        <label className="grid gap-1 text-sm">Reviewer<select name="assignedTo" className="admin-input" defaultValue={assignedTo ?? ""}>
          <option value="">Unassigned</option>
          {assignedTo && !reviewers.includes(assignedTo) && <option>{assignedTo}</option>}
          {reviewers.map((name) => <option key={name}>{name}</option>)}
        </select></label>
        <label className="grid gap-1 text-sm">Tags (comma-separated)<input className="admin-input" name="tags" maxLength={500} defaultValue={tags.join(", ")} /></label>
        <button type="submit" disabled={busy} className="brut-toggle w-fit bg-red">{busy ? "Working…" : "Save review"}</button>
      </form>
      <div className="flex flex-wrap gap-2">
        {([["SHORTLISTED", "Shortlist"], ["REJECTED", "Reject"]] as const).map(([next, label]) =>
          <button key={next} type="button" disabled={busy || status === next} className="brut-toggle"
            onClick={() => void send("PATCH", "", label === "Reject" ? "Application marked rejected" : "Application shortlisted", {
              status: next, reviewer: reviewer || undefined,
            })}>{label}</button>)}
      </div>
      <section className="border-t-2 border-white/25 pt-3">
        <h3 className="mb-2 font-semibold">Internal notes</h3>
        <form className="grid gap-2" onSubmit={async (event) => {
          event.preventDefault();
          if (await send("POST", "/notes", "Note added", { body, reviewer: reviewer || undefined })) setBody("");
        }}>
          <label className="grid gap-1 text-sm">Write a note<textarea className="admin-input" rows={3} required maxLength={3000}
            value={body} onChange={(event) => setBody(event.target.value)} /></label>
          <button type="submit" disabled={busy || !body.trim()} className="brut-toggle w-fit">Add note</button>
        </form>
        <ul className="mt-3 divide-y divide-white/20">{notes.map((note) => <li key={note.id} className="grid gap-1 py-3 text-sm">
          <p className="break-all">{note.author} · <time dateTime={note.createdAt}>{note.createdAt.slice(0, 10)}</time></p>
          <p className="whitespace-pre-wrap break-words">{note.body}</p>
          <button type="button" disabled={busy} className="brut-toggle w-fit" onClick={() => {
            if (window.confirm("Remove this internal note?")) void send("DELETE", "/notes/" + note.id, "Note removed");
          }}>Remove note</button>
        </li>)}</ul>
      </section>
      <button type="button" className="brut-toggle w-fit text-red-bright" onClick={() => setConfirming(true)}>Delete application</button>
      <AdminDialog open={confirming} title={`Delete ${refNumber} permanently?`} onClose={() => { if (!busy) setConfirming(false); }}>
        <p>This removes the review record and schedules any private attachments for deletion.</p>
        <button type="button" className="brut-toggle mt-3 bg-red" disabled={busy} onClick={() => void send("DELETE", "", "Application deleted")}>
          {busy ? "Deleting…" : "Delete permanently"}
        </button>
      </AdminDialog>
    </aside>
  );
}
