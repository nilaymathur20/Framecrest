"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FilmDetailsModal } from "./FilmDetailsModal";
import { FilmCard, StatusBadge } from "./FilmCard";
import { track } from "./track";
import type { Film } from "@/types/film";

const TYPES = ["Short Film", "Micro Drama", "Film", "Web Series"];

/**
 * All Films page with status/type filters.
 *
 * Filters are client-side over the full published list (which is small — a
 * production house won't have thousands of titles) so filtering is instant and
 * doesn't round-trip per keystroke.
 */
export function AllFilmsExplorer({ films }: { films: readonly Film[] }) {
  const [active, setActive] = useState<Film | null>(null);
  const [open, setOpen] = useState(false);

  const openedFromList = useRef(false);
  const openedFromUrl = useRef<string | null>(null);

  useEffect(() => {
    function readLocation() {
      const slug = new URLSearchParams(location.search).get("film");
      const film = films.find((entry) => entry.slug === slug);
      if (film) {
        setActive(film);
        if (openedFromUrl.current !== film.slug && !openedFromList.current) {
          openedFromUrl.current = film.slug;
          track("film_open", film.slug);
        }
      }
      setOpen(Boolean(film));
      if (!film) openedFromList.current = false;
    }
    readLocation();
    window.addEventListener("popstate", readLocation);
    return () => window.removeEventListener("popstate", readLocation);
  }, [films]);

  function view(film: Film) {
    openedFromUrl.current = film.slug;
    track("film_open", film.slug);
    const url = new URL(location.href);
    const fromList = !url.searchParams.has("film");
    url.searchParams.set("film", film.slug);
    if (fromList) window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
    openedFromList.current = fromList;
    setActive(film);
    setOpen(true);
  }

  const close = useCallback(() => {
    if (openedFromList.current) window.history.back();
    else {
      const url = new URL(location.href);
      url.searchParams.delete("film");
      window.history.replaceState(null, "", url);
      setOpen(false);
    }
  }, []);
  const [status, setStatus] = useState<"all" | "upcoming" | "released">("all");
  const [genre, setGenre] = useState("");
  const [year, setYear] = useState("");
  const genres = [...new Set(films.flatMap((film) => film.genres))].sort();
  const years = [...new Set(films.flatMap((film) => film.releaseYear ? [film.releaseYear] : []))].sort((a, b) => b - a);
  const [type, setType] = useState<string>("all");

  const filtered = films.filter((f) => {
    if (status !== "all" && f.status !== status) return false;
    if (type !== "all" && f.type !== type) return false;
    return (!genre || f.genres.includes(genre)) && (!year || String(f.releaseYear) === year);
  });

  const counts = {
    all: films.length,
    upcoming: films.filter((f) => f.status === "upcoming").length,
    released: films.filter((f) => f.status === "released").length,
  };

  return (
    <section id="films" aria-labelledby="films-title" className="catalogue mx-auto w-full max-w-7xl scroll-mt-24 px-6 py-16 sm:py-24">
      <header className="max-w-2xl">
        <p className="text-[10px] uppercase tracking-[0.3em] text-[#e10600]">{String(filtered.length).padStart(2, "0")} films</p>
        <h2 id="films-title" className="mt-3 font-display text-3xl font-medium leading-tight text-white sm:text-4xl">
          All Films
        </h2>
        <p className="measure-prose mt-3 text-sm leading-relaxed text-white/55">
          Every film produced by Framecrest Studios — upcoming and released.
        </p>
      </header>

      <div className="mt-10 flex flex-col gap-4 border-y border-white/10 py-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
          {(
            [
              ["all", "All"],
              ["upcoming", "Upcoming"],
              ["released", "Released"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => { setStatus(value); track("filter_use", undefined, "status"); }}
              aria-pressed={status === value}
              className={`rounded-none border px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] transition-colors ${
                status === value
                  ? "border-white bg-white text-black"
                  : "border-white/20 text-white/60 hover:border-white/50 hover:text-white"
              }`}
            >
              {label}
              <span className="ml-1.5 opacity-60">{counts[value]}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by type">
          <button
            type="button"
            onClick={() => { setType("all"); track("filter_use", undefined, "type"); }}
            aria-pressed={type === "all"}
            className={`rounded-none border px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] transition-colors ${
              type === "all"
                ? "border-white bg-white text-black"
                : "border-white/20 text-white/60 hover:border-white/50 hover:text-white"
            }`}
          >
            All types
          </button>
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => { setType(t); track("filter_use", undefined, "type"); }}
              aria-pressed={type === t}
              className={`rounded-none border px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] transition-colors ${
                type === t
                  ? "border-white bg-white text-black"
                  : "border-white/20 text-white/60 hover:border-white/50 hover:text-white"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="catalogue-extras flex flex-wrap gap-3">
        <label>Genre <select value={genre} onChange={(event) => { setGenre(event.target.value); track("filter_use", undefined, "genre"); }}>
          <option value="">All genres</option>{genres.map((item) => <option key={item}>{item}</option>)}
        </select></label>
        <label>Year <select value={year} onChange={(event) => { setYear(event.target.value); track("filter_use", undefined, "year"); }}>
          <option value="">All years</option>{years.map((item) => <option key={item}>{item}</option>)}
        </select></label>
      </div>
      <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.length === 0 ? (
          <p className="catalogue-empty col-span-full">Nothing here. Yet.</p>
        ) : (
          filtered.map((film) => <FilmCard key={film.id} film={film} onView={view} />)
        )}
      </div>

      <FilmDetailsModal film={active} open={open} onClose={close} />
      <div className="mt-12 flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-white/35">
        <StatusBadge status="released" />
        <StatusBadge status="upcoming" />
        <span>Counts shown are for the current catalogue.</span>
      </div>
    </section>
  );
}