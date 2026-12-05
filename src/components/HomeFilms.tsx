"use client";

import Link from "next/link";
import { FilmStills } from "./FilmStills";
import { FramecrestMark } from "./FramecrestMark";
import type { Film } from "@/types/film";

export function Hero({
  film,
  onView,
  preview,
  tagline,
}: {
  film: Film | null;
  onView: (film: Film) => void;
  preview: boolean;
  tagline?: string;
}) {
  return (
    <section className="hero raw-hero relative isolate bg-black">
      <div className="hero__media taped-print">
        <FilmStills first={film?.thumbnail1 || film?.thumbnail2 || "/preview/road.webp"} second={film?.thumbnail1 ? film.thumbnail2 : null} alt={film ? `Still from ${film.title}` : ""} sizes="(max-width: 767px) 100vw, 40vw" priority interval={8000} />
      </div>

      <div className="raw-hero__copy">
        <div className="max-w-3xl">
          {film ? (
            <p className="stamp hero-status">
              {preview ? "Prototype preview" : film.status === "released" ? "Now streaming" : "Coming soon"}
            </p>
          ) : <FramecrestMark tm={false} prominent />}
          <h1 className="hero__title giant misprint">
            {film?.title ?? tagline ?? "Original stories, brought to the screen."}
          </h1>
          {film && (
            <p className="hero-meta mt-6 text-sm text-white/85">
              {[film.director && `Directed by ${film.director}`, film.genres.join(" / "), film.releaseYear].filter(Boolean).join(" · ")}
            </p>
          )}
          <div className="mt-7 flex flex-wrap gap-3">
            {film ? (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => onView(film)}
                className="brut-toggle bg-white px-6 py-3 text-sm font-medium text-black hover:bg-white/85"
              >
                View film
              </button>
            ) : (
              <Link href="/#films" className="brut-toggle bg-white px-6 py-3 text-sm font-medium text-black hover:bg-white/85">
                Explore films
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
