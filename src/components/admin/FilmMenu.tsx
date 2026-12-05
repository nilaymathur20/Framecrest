"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { AdminFilmRow } from "@/lib/admin-films-data";

export function FilmMenu({ film, busy, duplicate, remove, changeVisibility }: {
  film: AdminFilmRow; busy: boolean; duplicate: () => void; remove: () => void; changeVisibility: () => void;
}) {
  const root = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function outside(event: PointerEvent) {
      if (root.current?.open && event.target instanceof Node && !root.current.contains(event.target)) root.current.open = false;
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);

  function closeAndFocus() {
    if (!root.current) return;
    root.current.open = false;
    root.current.querySelector("summary")?.focus();
  }

  const action = "block min-h-11 w-full px-3 py-2 text-left text-sm hover:bg-white/10 disabled:opacity-60";
  return (
    <details ref={root} className="relative" onKeyDown={(event) => {
      if (event.key !== "Escape" || !event.currentTarget.open) return;
      event.preventDefault();
      event.stopPropagation();
      closeAndFocus();
    }}>
      <summary className="ml-auto flex min-h-11 w-11 cursor-pointer list-none items-center justify-center hover:bg-white/10" aria-label={`Actions for ${film.title}`}>⋯</summary>
      <div className="admin-dialog absolute right-0 z-20 w-42 border border-white/15 bg-admin-raised p-1">
        <Link href={`/adminframe/films/${film.id}`} className={action}>Edit</Link>
        {film.published && <Link href={`/?film=${encodeURIComponent(film.slug)}#films`} target="_blank" className={action}>View on site</Link>}
        <button type="button" disabled={busy} className={action} onClick={() => { closeAndFocus(); duplicate(); }}>Duplicate</button>
        <button type="button" disabled={busy} className={action} onClick={() => { closeAndFocus(); changeVisibility(); }}>{film.published ? "Unpublish" : "Publish"}</button>
        <button type="button" disabled={busy} className={`${action} text-red-bright`} onClick={() => { closeAndFocus(); remove(); }}>Delete</button>
      </div>
    </details>
  );
}
