"use client";

import { track } from "./track";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FilmStills } from "./FilmStills";
import { StatusBadge } from "./FilmCard";
import { useCleanMotion } from "./useCleanMotion";
import type { ReviewSummary } from "@/lib/reviews-shared";
import type { Film } from "@/types/film";

/**
 * Expanded film card dialog.
 *
 * Opens from the card's thumbnail via a shared-layout `layoutId`, so the image
 * visibly grows rather than appearing in a new spot. Closes on Escape, outside
 * click, or the close button; locks body scroll while open.
 */
export function FilmDetailsModal({
  film,
  open,
  onClose,
}: {
  film: Film | null;
  open: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const reducedMotion = useCleanMotion();
  const [reviewInfo, setReviewInfo] = useState<{ slug: string; data: ReviewSummary } | null>(null);
  const reviewSlug = film?.published && film.slug !== "editor-preview" ? film.slug : null;
  const closeRef = useRef(onClose);

  useEffect(() => {
    if (!open || !reviewSlug) return;
    const controller = new AbortController();
    void fetch("/api/films/" + encodeURIComponent(reviewSlug) + "/reviews/summary", { signal: controller.signal })
      .then(async (response) => { if (response.ok) setReviewInfo({ slug: reviewSlug, data: await response.json() }); }).catch(() => {});
    return () => controller.abort();
  }, [open, reviewSlug]);

  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!open) return;

    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const controls = dialog.current?.querySelectorAll<HTMLElement>("button, a[href]");
      if (!controls?.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!dialog.current?.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      trigger?.focus({ preventScroll: true });
    };
  }, [open]);

  if (!film) return null;


  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="film-modal-backdrop"
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.3 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] flex items-end justify-center bg-black/95 p-0 sm:items-center sm:p-6"
        >
          <motion.div
            ref={dialog}
            initial={reducedMotion ? false : { opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: reducedMotion ? 1 : 0.98 }}
            transition={{ duration: reducedMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={film.title}
            className="case-file relative flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-y-auto rounded-sm border border-white/15 bg-neutral-950 pb-[env(safe-area-inset-bottom)] shadow-2xl"
          >
            <button
              ref={closeButton}
              type="button"
              onClick={onClose}
              aria-label="Close film details"
              className="absolute right-3 top-3 z-10 min-h-11 rounded-sm bg-red px-3 py-1.5 text-xs uppercase tracking-[0.18em] text-white/80  transition-colors hover:bg-black hover:text-white"
            >
              Close [X]
            </button>

            <div>
              <p className="case-file__label">Film file</p>
              <motion.div
                layoutId={reducedMotion ? undefined : `film-media-${film.id}`}
                className="relative aspect-[2.39] w-full overflow-hidden bg-neutral-900"
              >
                <FilmStills first={film.thumbnail1} second={film.thumbnail2} alt={`Still from ${film.title}`} />
              </motion.div>

              <div className="flex flex-col gap-4 p-5 sm:p-7">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={film.status} />
                  {film.type && (
                    <span className="rounded-[2px] border border-white/15 px-2 py-1 text-[10px] uppercase tracking-[0.18em] text-white/70">
                      {film.type}
                    </span>
                  )}
                </div>

                <h2 className="font-display text-2xl font-medium leading-tight text-white sm:text-3xl">
                  {film.title}
                </h2>

                <p className="text-xs uppercase tracking-[0.16em] text-white/50">
                  {[film.releaseYear, film.director].filter(Boolean).join(" · ")}
                </p>

                <div className="rule-red w-16" />

                <div>
                  <h3 className="mb-1.5 text-[10px] uppercase tracking-[0.22em] text-white/40">
                    About
                  </h3>
                  <p className="measure-prose text-sm leading-relaxed text-white/75">
                    {film.description}
                  </p>
                </div>

                <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <Meta label="Writer" value={film.writer} />
                  <Meta label="Genres" value={film.genres.join(", ")} />
                  <Meta label="Cast" value={film.cast.join(", ")} />
                </dl>

                {reviewSlug && <div className="space-y-2">
                  {reviewInfo?.slug === reviewSlug && reviewInfo.data.available && <>
                    <p className="text-sm">{reviewInfo.data.average === null ? "Not enough ratings yet." : reviewInfo.data.average.toFixed(1) + " / 5"} · {reviewInfo.data.count} ratings</p>
                    {reviewInfo.data.top?.excerpt && <blockquote className="border-l-2 border-white pl-3 text-sm">“{reviewInfo.data.top.excerpt}” — {reviewInfo.data.top.authorName}</blockquote>}
                  </>}
                  <a className="review-control inline-flex items-center" href={`/films/${encodeURIComponent(reviewSlug)}#reviews`}>{film.status === "released" ? "Read all reviews" : "Film page"}</a>
                </div>}
                <div className="mt-auto flex flex-wrap gap-3 pt-2">
                  {film.watchUrl && (
                    <a
                      href={film.watchUrl}
                      onClick={() => track("watch_click", film.slug)}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="rounded-none bg-white px-4 py-2 text-[11px] uppercase tracking-[0.2em] text-black transition-colors hover:bg-white/85"
                    >
                      Watch now
                    </a>
                  )}
                  {film.trailerUrl && (
                    <a
                      href={film.trailerUrl}
                      onClick={() => track("trailer_click", film.slug)}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="rounded-none border border-white/25 px-4 py-2 text-[11px] uppercase tracking-[0.2em] text-white transition-colors hover:border-white/60"
                    >
                      Trailer
                    </a>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Meta({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className="mb-1 text-[10px] uppercase tracking-[0.2em] text-white/40">{label}</dt>
      <dd className="text-white/80">{value || "—"}</dd>
    </div>
  );
}
