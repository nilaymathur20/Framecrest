"use client";

import { useCallback, useState } from "react";
import { motion } from "framer-motion";
import { FilmStills } from "./FilmStills";
import { FilmDetailsModal } from "./FilmDetailsModal";
import { useCleanMotion } from "./useCleanMotion";
import type { Film } from "@/types/film";

/**
 * Collapsed film card.
 *
 * - Two thumbnails crossfade every 3.5s, pausing on hover. Static (no fade)
 *   when the visitor prefers reduced motion.
 * - The thumbnail carries a `layoutId` so the detail modal can genuinely
 *   expand from it using a shared-layout animation.
 * - Shows title, year/director, genre, writer, cast, description, status badge.
 */
export function FilmCard({ film, onView }: { film: Film; onView?: (film: Film) => void }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  const close = useCallback(() => setModalOpen(false), []);
  const reducedMotion = useCleanMotion();
  return (
    <>
      <motion.article
        layout
        initial={false}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="film-card group relative flex flex-col overflow-hidden rounded-sm border border-white/10 bg-neutral-950 transition-colors duration-500 hover:border-red/80 focus-within:border-red"
      >
        <button
          type="button"
          onClick={() => (onView ? onView(film) : setModalOpen(true))}
          aria-haspopup="dialog"
          aria-label={`View details for ${film.title}`}
          onPointerEnter={(event) => {
            if (event.pointerType !== "touch") setHovered(true);
          }}
          onPointerLeave={() => setHovered(false)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="flex flex-col items-stretch text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-red"
        >
          <div className="film-card__media relative aspect-[2.39] w-full overflow-hidden bg-neutral-900">
            <motion.div
              layoutId={reducedMotion ? undefined : `film-media-${film.id}`}
              className="absolute inset-0"
            >
              <FilmStills first={film.thumbnail1} second={film.thumbnail2} paused={hovered || focused || modalOpen} />
            </motion.div>


            <div className="absolute left-3 top-3">
              <StatusBadge status={film.status} />
            </div>

            {film.type && (
              <div className="absolute bottom-3 left-3">
                <span className="rounded-[2px] bg-black/60 px-2 py-1 text-[10px] uppercase tracking-[0.18em] text-white/80 backdrop-blur-sm">
                  {film.type}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-1 flex-col gap-2 p-4">
            <h3 className="font-display text-lg font-medium leading-tight text-white">
              {film.title}
            </h3>

            <p className="text-sm text-white/65">
              {[film.releaseYear, film.director, film.genres.join(" / ")].filter(Boolean).join(" · ")}
            </p>

            {film.writer && <p className="text-sm text-white/65">Written by {film.writer}</p>}
            {film.cast.length > 0 && <p className="text-sm text-white/65">Cast · {film.cast.join(", ")}</p>}

            <p className="line-clamp-2 text-sm leading-relaxed text-white/70">
              {film.description}
            </p>

            <span className="mt-2 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-white/40 transition-colors group-hover:text-white/80">
              View details
            </span>
          </div>
        </button>
      </motion.article>

      {!onView && (
        <FilmDetailsModal film={film} open={modalOpen} onClose={close} />
      )}
    </>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const released = status === "released";
  return (
    <span
      className={`stamp inline-block rounded-[2px] px-2 py-1 text-[10px] font-medium uppercase tracking-[0.18em] ${
        released ? "bg-white/90 text-black" : "bg-[#e10600] text-white"
      }`}
    >
      {released ? "Released" : "Upcoming"}
    </span>
  );
}
