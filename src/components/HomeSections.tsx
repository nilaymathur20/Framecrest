"use client";

import { useCallback, useState } from "react";
import { Hero } from "@/components/HomeFilms";
import { FilmTicker } from "./FilmTicker";
import { FilmDetailsModal } from "@/components/FilmDetailsModal";
import { track } from "./track";
import type { Film } from "@/types/film";

export function HomeSections({
  featured,
  preview,
  tagline,
}: {
  featured: Film | null;
  preview: boolean;
  tagline?: string;
}) {
  const [active, setActive] = useState<Film | null>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  function view(film: Film) {
    track("film_open", film.slug);
    setActive(film);
    setOpen(true);
  }

  return (
    <>
      <Hero film={featured} onView={view} preview={preview} tagline={tagline} />
      <FilmTicker />
      <FilmDetailsModal film={active} open={open} onClose={close} />
    </>
  );
}
