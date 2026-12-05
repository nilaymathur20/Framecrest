"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { HiringForm } from "./HiringForm";
import { track } from "./track";
import type { HiringPublic } from "@/lib/hiring-shared";

export function HiringChoices({ settings, email }: { settings: HiringPublic; email: string }) {
  const parameter = useSearchParams().get("apply");
  const match = parameter === "crew" ? "CREW" : parameter === "team" ? "TEAM" : null;
  const type = match && settings.open[match] ? match : null;
  const dialog = useRef<HTMLDialogElement>(null);
  const shown = useRef("");

  function close() {
    const url = new URL(location.href);
    url.searchParams.delete("apply");
    window.history.replaceState(null, "", url);
  }

  useEffect(() => {
    const element = dialog.current;
    if (!element || !type) { shown.current = ""; return; }
    const trigger = document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
    element.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (shown.current !== type) {
      track("apply_open", undefined, type.toLowerCase());
      shown.current = type;
    }
    return () => {
      element.close();
      document.body.style.overflow = previous;
      (trigger ?? document.getElementById(`apply-${type.toLowerCase()}`))?.focus({ preventScroll: true });
    };
  }, [type]);

  return (
    <section id="work-with-us" className="mx-auto max-w-6xl px-6 py-10">
      <h2 className="giant mb-4 text-4xl sm:text-5xl">Work with us</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {([
          ["CREW", "Join the Crew", "Technicians", "Camera, lighting, sound, editing, grip and VFX.", "Apply as Crew"],
          ["TEAM", "Join the Team", "Creative roles", "Writing, directing, acting, casting, music and more.", "Apply to the Team"],
        ] as const).map(([key, title, label, detail, action]) => (
          <article key={key} className="hiring-path flex flex-col items-start gap-3">
            <p className="font-mono text-sm">{label}</p>
            <h3 className="giant text-3xl">{title}</h3>
            <p>{detail}</p>
            <button type="button" id={`apply-${key.toLowerCase()}`} className="brut-toggle mt-auto"
              disabled={!settings.open[key]} onClick={() => {
                const url = new URL(location.href);
                url.searchParams.set("apply", key.toLowerCase());
                window.history.pushState(null, "", url);
              }}>{settings.open[key] ? action : "Not hiring right now"}</button>
            {!settings.open[key] && <p className="text-sm">{settings.closedMessage}</p>}
          </article>
        ))}
      </div>
      {match && !type && <p role="status" className="mt-4">The {match.toLowerCase()} application path is currently closed.</p>}
      <p className="mt-5 border-l-4 border-red pl-3 font-semibold">Framecrest Studios never asks applicants for money or fees.</p>
      <dialog ref={dialog} aria-labelledby="hiring-modal-label" className="hiring-dialog"
        onCancel={(event) => { event.preventDefault(); close(); }}>
        {type && <>
          <header className="sticky top-0 z-10 mb-3 flex items-center justify-between gap-2 border-b-2 border-white bg-black py-2">
            <h2 id="hiring-modal-label" className="giant text-2xl">{type === "CREW" ? "Crew application" : "Team application"}</h2>
            <button type="button" className="brut-toggle" onClick={close}>Close [X]</button>
          </header>
          <HiringForm key={type} type={type} settings={settings} email={email} onComplete={close} />
        </>}
      </dialog>
    </section>
  );
}
