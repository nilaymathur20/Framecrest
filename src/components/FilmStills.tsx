"use client";

import { useEffect, useState } from "react";

import { useCleanMotion } from "./useCleanMotion";
import { FilmImage } from "./FilmImage";

export function FilmStills({
  first,
  second,
  interval = 3500,
  paused = false,
  priority = false,
  sizes,
  alt = "",
}: {
  first?: string | null;
  second?: string | null;
  interval?: number;
  paused?: boolean;
  priority?: boolean;
  sizes?: string;
  alt?: string;
}) {
  const [alternate, setAlternate] = useState(false);
  const reducedMotion = useCleanMotion();
  const primary = first || second;
  const crossfade = Boolean(first && second && first !== second) && !reducedMotion;

  useEffect(() => {
    if (!crossfade || paused) return;
    const timer = window.setInterval(() => { if (!document.hidden) setAlternate((current) => !current); }, interval);
    return () => window.clearInterval(timer);
  }, [crossfade, paused, interval]);

  if (!primary) return null;
  return (
    <>
      <FilmImage src={primary} alt={alt} sizes={sizes} className="crossfade-layer size-full object-cover"
        loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} />
      {crossfade && second && (
        <FilmImage src={second} alt="" sizes={sizes} className="crossfade-layer size-full object-cover"
          style={{ opacity: alternate ? 1 : 0 }} loading="lazy" />
      )}
    </>
  );
}
