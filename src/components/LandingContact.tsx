import { Suspense } from "react";
import { ContactForm } from "./ContactForm";
import type { Settings } from "@/types/film";

export function LandingContact({ settings }: { settings: Settings | null }) {
  return (
    <section id="contact" aria-labelledby="hello-title" className="contact-page scroll-mt-24">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-12 px-6 py-16 sm:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-20">
          <header>

            <h2 id="hello-title" className="mt-3 font-display text-3xl font-medium leading-tight text-white sm:text-4xl">
              Say hello
            </h2>
            <p className="measure-prose mt-4 text-sm leading-relaxed text-white/55">
              Whether you have a project in mind, want to collaborate, or need to
              get in touch with the studio, send a note and we’ll be in touch.
            </p>

            <div className="mt-8 space-y-3 text-sm text-white/60">
              <p>
                <span className="text-[10px] uppercase tracking-[0.22em] text-white/35">Email</span>
                <br />
                {settings?.contactEmail ? (
                  <a href={`mailto:${settings.contactEmail}`} className="text-white/80 underline decoration-white/20 underline-offset-4">
                    {settings.contactEmail}
                  </a>
                ) : (
                  <a href="mailto:hello@framecreststudios.com">hello@framecreststudios.com</a>
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(settings?.socialLinks ?? {}).filter(([, url]) => Boolean(url)).map(([label, url]) => (
                  <a key={label} data-track="social_click" data-platform={label.toLowerCase()} href={url} target="_blank" rel="noreferrer">{label}</a>
                ))}
              </div>
              <p className="pt-2 text-[11px] uppercase tracking-[0.18em] text-white/35">
                Framecrest Studios · Established 2027
              </p>
            </div>
          </header>

          <Suspense fallback={<p className="contact-paper">Loading the contact form…</p>}><ContactForm siteKey={process.env.TURNSTILE_SITE_KEY} /></Suspense>
        </div>
    </section>
  );
}
