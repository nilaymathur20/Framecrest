"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function FilmRowActions({
  filmId,
  title,
  published,
}: {
  filmId: string;
  title: string;
  published: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function deleteFilm() {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/films/${filmId}`, { method: "DELETE" });
      if (res.ok) {
        setOpen(false);
        router.refresh();
      } else {
        setBusy(false);
        setConfirming(false);
        alert("Delete failed. Please try again.");
      }
    } catch {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <div className="relative flex justify-end gap-2">
      <button
        type="button"
        onClick={() => router.push(`/adminframe/films/${filmId}`)}
        className="rounded-none border border-white/15 px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] text-white/60 transition-colors hover:border-white/40 hover:text-white"
      >
        Edit
      </button>
      <button
        type="button"
        onClick={() => setConfirming((v) => !v)}
        aria-label={`Delete ${title}`}
        aria-expanded={confirming}
        className="rounded-none border border-white/10 px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] text-white/40 transition-colors hover:border-red-500/60 hover:text-red-400"
      >
        Delete
      </button>

      {confirming && (
        <div className="absolute right-0 top-8 z-20 w-52 rounded-sm border border-white/15 bg-neutral-900 p-3 shadow-xl">
          <p className="text-xs text-white/80">Delete “{title}”?</p>
          <p className="mt-1 text-[11px] text-white/40">This cannot be undone.</p>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="rounded-none border border-white/15 px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-white/60 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={deleteFilm}
              className="rounded-none bg-[#e10600] px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-white disabled:opacity-50"
            >
              {busy ? "Deleting…" : "Delete"}
            </button>
          </div>
        </div>
      )}

      {!published && (
        <span className="self-center text-[10px] uppercase tracking-[0.16em] text-white/25">
          Draft
        </span>
      )}
    </div>
  );
}