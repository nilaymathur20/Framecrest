"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { useToast } from "./ToastProvider";
import { AdminDialog } from "./AdminDialog";
import { FilmMenu } from "./FilmMenu";
import type { AdminFilmRow } from "@/lib/admin-films-data";

const tabs = [
  { key: "all", label: "All" }, { key: "upcoming", label: "Upcoming" },
  { key: "released", label: "Released" }, { key: "drafts", label: "Drafts" },
] as const;

function inTab(film: AdminFilmRow, tab: string | null) {
  if (tab === "drafts") return !film.published;
  if (tab === "upcoming" || tab === "released") return film.published && film.status === tab;
  return true;
}

export function FilmsTable({ films }: { films: AdminFilmRow[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const { toast } = useToast();
  const tab = params.get("tab");
  const query = params.get("q") ?? "";
  const sort = params.get("sort") ?? "edited";
  const [selected, setSelected] = useState<string[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [order, setOrder] = useState<{ original: AdminFilmRow[]; ids: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<AdminFilmRow[]>([]);
  const drag = useRef<string | null>(null);
  const deletion = useRef<{ ids: string; id: string } | null>(null);
  const keys = useRef(new Map<string, string>());
  const base = films.filter((film) => !hidden.includes(film.id));
  const filtered = base.filter((film) => inTab(film, tab) &&
    [film.title, film.director, ...film.cast].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const currentOrder = order?.original === films ? new Map(order.ids.map((id, index) => [id, index])) : null;
  const visible = [...filtered].sort((a, b) => {
    if (sort === "title") return a.title.localeCompare(b.title);
    if (sort === "year") return (b.releaseYear ?? 0) - (a.releaseYear ?? 0);
    if (sort === "order") return currentOrder ? (currentOrder.get(a.id) ?? Infinity) - (currentOrder.get(b.id) ?? Infinity) : 0;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
  const canReorder = sort === "order" && (!tab || tab === "all") && !query && base.length === films.length;
  const selection = selected.filter((id) => base.some((film) => film.id === id));

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value); else next.delete(key);
    window.history.replaceState(null, "", next.size ? `?${next}` : location.pathname);
  }

  async function mutation(path: string, method: string, payload?: object) {
    const body = payload ? JSON.stringify(payload) : undefined;
    const operation = `${method}:${path}:${body ?? ""}`;
    const key = keys.current.get(operation) ?? crypto.randomUUID();
    keys.current.set(operation, key);
    const response = await fetch(path, { method, body, headers: { "Content-Type": "application/json", "Idempotency-Key": key } });
    const data = await response.json();
    if (response.status < 500) keys.current.delete(operation);
    if (!response.ok) throw new Error(data.error ?? "Could not update films.");
    return data;
  }

  async function bulk(action: "publish" | "unpublish", ids: string[]) {
    setBusy(true);
    try {
      await mutation("/api/admin/films/bulk", "PATCH", { action, ids });
      setSelected([]);
      toast(action === "publish" ? "Films published" : "Films unpublished");
      router.refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not update films", { kind: "error" });
    } finally { setBusy(false); }
  }

  async function duplicate(film: AdminFilmRow) {
    setBusy(true);
    try {
      const result = await mutation(`/api/admin/films/${film.id}/duplicate`, "POST");
      toast("Draft duplicated");
      router.push(`/adminframe/films/${result.film.id}`);
      router.refresh();
    } catch { toast("Could not duplicate the film", { kind: "error" }); }
    finally { setBusy(false); }
  }

  async function remove() {
    const ids = confirmation.map((film) => film.id);
    const name = confirmation.length === 1 ? `“${confirmation[0].title}”` : `${ids.length} films`;
    const deletionIds = JSON.stringify([...ids].sort());
    if (deletion.current?.ids !== deletionIds) deletion.current = { id: crypto.randomUUID(), ids: deletionIds };
    const { id } = deletion.current;
    setBusy(true);
    try {
      const { deadline } = await mutation("/api/admin/films/deletions", "POST", { id, ids });
      deletion.current = null;
      setConfirmation([]);
      setSelected([]);
      setHidden((current) => [...current, ...ids]);
      const remaining = Math.max(0, Number(deadline) - Date.now());
      if (remaining > 0) toast(`Deleting ${name}`, { duration: remaining, action: {
        label: "Undo",
        onClick: async () => {
          try {
            await mutation(`/api/admin/films/deletions?id=${id}`, "DELETE");
            setHidden((current) => current.filter((filmId) => !ids.includes(filmId)));
            toast("Deletion canceled");
            router.refresh();
            return true;
          } catch (error) {
            toast(error instanceof Error ? error.message : "Could not undo the deletion", { kind: "error" });
            return false;
          }
        },
      } });
      window.setTimeout(() => {
        void fetch("/api/admin/films").catch(() => {}).finally(() => router.refresh());
      }, remaining + 500);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not schedule deletion", { kind: "error" });
    }
    finally { setBusy(false); }
  }

  async function reorder(from: string, to: string) {
    if (busy || !canReorder || from === to) return;
    const ids = visible.map((film) => film.id);
    const fromIndex = ids.indexOf(from);
    const toIndex = ids.indexOf(to);
    if (fromIndex < 0 || toIndex < 0) return;
    const next = [...ids];
    next.splice(toIndex, 0, next.splice(fromIndex, 1)[0]);
    const previous = order;
    setOrder({ original: films, ids: next });
    setBusy(true);
    try {
      await mutation("/api/admin/films/reorder", "PATCH", { ids: next });
      toast("Film order saved");
      router.refresh();
    } catch (error) {
      setOrder(previous);
      router.refresh();
      toast(error instanceof Error ? error.message : "Could not update film order", { kind: "error" });
    } finally { setBusy(false); }
  }

  return (
    <div>
      {selection.length ? (
        <div className="admin-panel flex flex-wrap items-center gap-3 p-3">
          <strong>{selection.length} selected</strong>
          <button className="min-h-11 px-2" disabled={busy} onClick={() => bulk("publish", selection)}>Publish</button>
          <button className="min-h-11 px-2" disabled={busy} onClick={() => bulk("unpublish", selection)}>Unpublish</button>
          <button className="min-h-11 px-2 text-red-bright" disabled={busy} onClick={() => setConfirmation(base.filter((film) => selection.includes(film.id)))}>Delete</button>
          <button className="min-h-11 px-2" onClick={() => setSelected([])}>Clear</button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <div aria-label="Filter films" className="flex flex-wrap gap-1">
            {tabs.map(({ key, label }) => (
              <button key={key} aria-pressed={(tab ?? "all") === key} onClick={() => setFilter("tab", key === "all" ? "" : key)}
                className="min-h-11 rounded-lg px-3 text-sm text-white/75 aria-pressed:bg-white aria-pressed:text-black">
                {label} <span className="ml-1">{base.filter((film) => inTab(film, key)).length}</span>
              </button>
            ))}
          </div>
          <input aria-label="Search films" placeholder="Search title, director, cast…" value={query}
            onChange={(event) => setFilter("q", event.target.value)} className="admin-input max-w-64" />
          <select aria-label="Sort films" value={sort} onChange={(event) => setFilter("sort", event.target.value)} className="admin-input max-w-40">
            <option value="edited">Last edited</option><option value="title">Title</option>
            <option value="year">Year</option><option value="order">Public order</option>
          </select>
        </div>
      )}
      {canReorder && <p className="mt-3 text-sm text-white/65">Drag the handle or press ↑ and ↓ on it to reorder films.</p>}
      {!visible.length ? (
        <p className="admin-panel mt-5 p-8 text-sm text-white/75">
          {base.length ? "No films match these filters." : <>No films yet. <Link href="/adminframe/films/new" className="text-red-bright">Add your first film.</Link></>}
        </p>
      ) : (
        <div className="admin-panel mt-5">
          <table className="w-full text-left max-md:block">
            <thead className="border-b border-white/10 max-md:sr-only">
              <tr>{["Select", "Film", "Status", "Visibility", "Year", "Last edited", "Actions"].map((column) => <th key={column} scope="col" className="px-3 py-3 text-sm font-medium text-white/70">{column}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-white/10 max-md:block">
              {visible.map((film, index) => (
                <tr key={film.id} className="group cursor-pointer hover:bg-white/[.04] max-md:grid max-md:grid-cols-[auto_minmax(0,1fr)_auto] max-md:items-center"
                  onClick={(event) => {
                    if (event.target instanceof Element && !event.target.closest("a, button, input, label, details")) {
                      router.push(`/adminframe/films/${film.id}`);
                    }
                  }}
                  onDragOver={(event) => { if (canReorder) event.preventDefault(); }}
                  onDrop={(event) => { if (!drag.current) return; event.preventDefault(); void reorder(drag.current, film.id); drag.current = null; }}>
                  <td className="px-2 py-2">
                    <label className="flex min-h-11 min-w-11 items-center justify-center"><input type="checkbox" aria-label={`Select ${film.title}`} checked={selection.includes(film.id)}
                      onChange={(event) => setSelected((current) => event.target.checked ? [...current, film.id] : current.filter((id) => id !== film.id))} /></label>
                    {canReorder && <button draggable type="button" aria-label={`Reorder ${film.title}`} className="min-h-11 min-w-11 cursor-grab"
                      onDragStart={(event) => { drag.current = film.id; event.dataTransfer.setData("text/plain", film.id); }}
                      onDragEnd={() => { drag.current = null; }}
                      onKeyDown={(event) => {
                        const next = visible[index + (event.key === "ArrowUp" ? -1 : 1)];
                        if (next && ["ArrowUp", "ArrowDown"].includes(event.key)) { event.preventDefault(); void reorder(film.id, next.id); }
                      }}>⠿</button>}
                  </td>
                  <td className="min-w-0 px-2 py-3">
                    <Link href={`/adminframe/films/${film.id}`} className="flex min-h-11 items-center gap-3 text-sm">
                      {film.thumbnail1 ? <img src={film.thumbnail1} loading="lazy" alt="" className="aspect-video w-18 shrink-0 rounded-md object-cover lg:w-28" /> :
                        <span className="aspect-video w-18 shrink-0 rounded-md bg-white/8 lg:w-28" />}
                      <span className="min-w-0"><strong className="block truncate">{film.title}</strong>
                        <span className="block truncate text-white/65">{film.director}</span>
                        {film.ratingCount > 0 && <span className="block tabular-nums">{(film.ratingSum / film.ratingCount).toFixed(1)} / 5 ({film.ratingCount})</span>}
                        <span className="block text-xs capitalize text-white/65 md:hidden">{film.status} · {film.published ? "Published" : "Draft"}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-2 text-sm capitalize text-white/70 max-md:hidden">{film.status}</td>
                  <td className={`px-2 text-sm max-md:hidden ${film.published ? "text-success" : "text-warning"}`}>{film.published ? "Published" : "Draft"}</td>
                  <td className="px-2 text-sm text-white/70 max-md:hidden">{film.releaseYear ?? "—"}</td>
                  <td className="px-2 text-sm text-white/70 max-md:hidden"><time dateTime={film.updatedAt}>{film.updatedAt.slice(0, 10)}</time></td>
                  <td className="px-2 py-2 text-right">
                    <FilmMenu film={film} busy={busy} duplicate={() => duplicate(film)} remove={() => setConfirmation([film])}
                      changeVisibility={() => bulk(film.published ? "unpublish" : "publish", [film.id])} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AdminDialog open={confirmation.length > 0} onClose={() => { if (!busy) setConfirmation([]); }} title={confirmation.length === 1 ? `Delete “${confirmation[0]?.title}”?` : `Delete ${confirmation.length} films?`}>
        <p className="text-sm text-white/70">You can undo this for a few seconds after confirming.</p>
        <button type="button" disabled={busy} className="mt-4 min-h-11 rounded-lg bg-red px-4 text-sm" onClick={remove}>{busy ? "Scheduling…" : "Delete"}</button>
      </AdminDialog>
    </div>
  );
}
