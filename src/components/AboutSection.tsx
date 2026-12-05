"use client";

import { track } from "./track";

import { useEffect, useRef } from "react";
import type { About } from "@/types/film";
import { FilmImage } from "./FilmImage";

export function AboutSection({ about }: { about: About }) {
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    const target = section.current;
    if (!target || location.pathname !== "/") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      track("about_view");
      observer.disconnect();
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  const blocks = about.body.trim().split(/\r?\n(?:[ \t]*\r?\n)+/).filter(Boolean);
  const initials = about.founderName.trim().split(/\s+/).slice(0, 2).map((name) => name[0]).join("");

  return (
    <section ref={section} id="about" aria-label="About Framecrest Studios" className="credits paper-section w-full scroll-mt-24 px-6 py-20 sm:py-28">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
        {/* Portrait */}
        <div
          className="about-print taped-print relative bg-neutral-900"
        >
          <div className="torn aspect-[4/5] w-full overflow-hidden bg-neutral-900">
            {about.photoUrl ? (
              <FilmImage
                src={about.photoUrl}
                alt={`Portrait of ${about.founderName}`}
                loading="lazy"
                className="relative block size-full"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-neutral-900 to-neutral-950 px-6 text-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-full border border-white/15 font-display text-xl text-white/40">
                  {initials}
                </div>
                <p className="text-[10px] uppercase tracking-[0.22em] text-white/30">
                  Portrait forthcoming
                </p>
              </div>
            )}
          </div>
          <p className="about-caption">{about.founderName} / {about.role}</p>
        </div>

        {/* Copy */}
        <div className="flex flex-col justify-center">
          <h2 className="mb-6 font-display text-3xl text-balance sm:text-4xl">{about.heading ?? "Framecrest Studios"}</h2>
          <p
            className="text-xs uppercase tracking-[0.22em] text-red-bright"
          >
            {about.role}
          </p>

          <h3
            className="mt-4 font-display text-2xl font-medium leading-tight text-white sm:text-3xl"
          >
            {about.founderName}
          </h3>

          <div
            className="mt-4 flex items-center gap-3"
          >
            <hr className="rule-red w-16" />
            <span className="h-px flex-1 bg-white/10" />
          </div>

          {/* Pull-quote */}
          <blockquote
            className="mt-8 font-editorial text-2xl font-light italic leading-snug text-white/85 sm:text-2xl"
          >
            “{about.quote}”
          </blockquote>

          <div
            className="about-body mt-6 space-y-4"
          >
            {blocks.map((block, i) => (
              <p key={i} className="measure-prose whitespace-pre-line font-editorial text-base leading-[1.75] text-white/65">
                {block.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/).map((part, index) =>
                  part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={index}>{part.slice(2, -2)}</strong> :
                    part.startsWith("*") && part.endsWith("*") && part.length > 2 ? <em key={index}>{part.slice(1, -1)}</em> : part,
                )}
              </p>
            ))}
          </div>

          {/* Signature */}
          <div
            className="mt-8"
          >
            <p aria-hidden="true" className="font-signature text-3xl text-white/85">
              {about.founderName}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
