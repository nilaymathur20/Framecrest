"use client";

import { track } from "./track";

export function FilmPageLinks({ slug, trailer, watch }: { slug: string; trailer: string | null; watch: string | null }) {
  if (!trailer && !watch) return null;
  return <div className="flex flex-wrap gap-3">
    {trailer && <a className="review-control inline-flex items-center" href={trailer} target="_blank" rel="noopener noreferrer" onClick={() => track("trailer_click", slug)}>Trailer</a>}
    {watch && <a className="review-control review-primary inline-flex items-center" href={watch} target="_blank" rel="noopener noreferrer" onClick={() => track("watch_click", slug)}>Watch now</a>}
  </div>;
}
