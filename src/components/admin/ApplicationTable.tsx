"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { applicationStatuses, statusLabel, type HiringStatus, type HiringType } from "@/lib/hiring-shared";
import { useToast } from "./ToastProvider";

export type ApplicationListItem = {
  id: string; name: string; ref: string; type: HiringType; status: HiringStatus; read: boolean;
  city: string; primaryRole: string; experience: string; rating: number | null; assignedTo: string | null;
  tags: string[]; createdAt: string;
};

export function ApplicationTable({ rows, reviewers, query }: {
  rows: ApplicationListItem[]; reviewers: string[]; query: string;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { toast } = useToast();
  const current = selected.filter((id) => rows.some((row) => row.id === id));
  if (!rows.length) return <p className="admin-panel mt-4 p-5">No applications match these filters.</p>;

  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const status = String(form.get("status") ?? "");
    const reviewer = String(form.get("reviewer") ?? "");
    const assignee = String(form.get("assignee") ?? "");
    const tag = String(form.get("tag") ?? "").trim();
    if (!status && !assignee && !tag) { toast("Choose a status, reviewer, or tag.", { kind: "error" }); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/admin/applications/bulk", { method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: current, change: { status: status || undefined, reviewer: reviewer || undefined,
          assignedTo: assignee === "unassigned" ? null : assignee || undefined, tag: tag || undefined } }) });
      const result = await response.json();
      if (!response.ok) throw Error(result.error ?? "Could not update applications");
      toast(`${result.count} applications updated`);
      setSelected([]);
      window.dispatchEvent(new Event("admin:unread"));
      router.refresh();
    } catch (error) { toast(error instanceof Error ? error.message : "Could not update applications.", { kind: "error" }); }
    finally { setBusy(false); }
  }

  const exportQuery = new URLSearchParams(query);
  exportQuery.set("ids", current.join(","));

  return (
    <section className="mt-4 grid gap-3">
      {current.length > 0 && <form onSubmit={apply} className="admin-panel flex flex-wrap items-end gap-3 p-3">
        <strong className="self-center">{current.length} selected</strong>
        <label className="grid gap-1 text-sm">Status<select name="status" className="admin-input"><option value="">Keep status</option>
          {applicationStatuses.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Assign reviewer<select name="assignee" className="admin-input">
          <option value="">Keep reviewer</option><option value="unassigned">Unassigned</option>
          {reviewers.map((name) => <option key={name}>{name}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Add tag<input name="tag" className="admin-input" maxLength={36} /></label>
        {reviewers.length > 0 && <label className="grid gap-1 text-sm">Reviewing as<select name="reviewer" className="admin-input">
          <option value="">Signed-in account</option>{reviewers.map((name) => <option key={name}>{name}</option>)}</select></label>}
        <button type="submit" className="brut-toggle" disabled={busy}>{busy ? "Updating…" : "Apply changes"}</button>
        <a className="brut-toggle" href={`/api/admin/applications/export?${exportQuery}`}>Export selected</a>
      </form>}
      <div className="admin-panel overflow-visible">
        <table className="w-full text-left text-sm max-md:block">
          <thead className="max-md:sr-only">
            <tr>{["Select", "Applicant", "Type", "Role", "City", "Rating", "Status", "Applied"].map((name) =>
              <th key={name} scope="col" className="p-2">{name}</th>)}</tr>
          </thead>
          <tbody className="max-md:block">{rows.map((row) => <tr key={row.id} className="max-md:grid max-md:grid-cols-[auto_minmax(0,1fr)] max-md:border-b max-md:border-white/25">
            <td><label className="flex min-h-11 min-w-11 items-center justify-center">
              <input type="checkbox" aria-label={`Select ${row.name}`} checked={current.includes(row.id)} onChange={(event) =>
                setSelected((ids) => event.target.checked ? [...ids, row.id] : ids.filter((id) => id !== row.id))} />
            </label></td>
            <td className="min-w-0 p-2">
              <Link prefetch={false} href={`/adminframe/applications/${row.id}${query ? "?" + query : ""}`}
                className={`flex min-h-11 flex-col justify-center break-words ${!row.read ? "font-bold" : ""}`}>
                <span>{!row.read && <span aria-label="Unread" className="mr-2 inline-block size-2 bg-red-bright" />}{row.name}</span>
                <span className="text-xs font-normal text-white/70">{row.ref}</span>
                <span className="md:hidden">{row.primaryRole} · {statusLabel(row.status)}</span>
              </Link>
            </td>
            <td className="p-2 max-md:hidden">{row.type}</td><td className="p-2 max-md:hidden">{row.primaryRole}</td>
            <td className="p-2 max-md:hidden">{row.city}</td><td className="p-2 max-md:hidden">{row.rating ? `${row.rating}/5` : "—"}</td>
            <td className="p-2 max-md:hidden">{statusLabel(row.status)}</td>
            <td className="p-2 max-md:hidden"><time dateTime={row.createdAt}>{row.createdAt.slice(0, 10)}</time></td>
          </tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}
