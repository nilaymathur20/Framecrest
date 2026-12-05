import Link from "next/link";
import { SiteAnalytics } from "./SiteAnalytics";
import { AnalyticsConsent } from "./AnalyticsConsent";
import { analyticsSite } from "@/lib/analytics-config";
import { CleanMode } from "./CleanMode";
import { FramecrestMark } from "./FramecrestMark";
import type { Settings } from "@/types/film";

export function Footer({ settings }: { settings: Settings | null }) {
  const socials = settings?.socialLinks ?? {};
  const contactEmail = settings?.contactEmail;
  const collectAnalytics = Boolean(analyticsSite());

  return (
    <footer className="studio-footer red-block">
      {collectAnalytics && <SiteAnalytics />}
      <div className="mx-auto w-full max-w-6xl px-6 pt-16 sm:pt-24">
        {/* Huge wordmark close */}
        <p className="footer-title select-none font-display text-[clamp(3rem,13vw,12rem)] font-semibold leading-[0.85] tracking-[0.01em] text-white">
          Framecrest
        </p>

        <div className="mt-10 grid grid-cols-1 gap-8 border-t border-white/10 py-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <FramecrestMark />
            <p className="measure-prose mt-5 max-w-sm text-sm leading-relaxed text-white/45">
              An independent film production company established in 2027, making
              short films, micro dramas, and the features and web series to come.
            </p>
          </div>

          <nav aria-label="Footer" className="flex flex-col gap-2.5">
            <p className="mb-1 text-[10px] uppercase tracking-[0.25em] text-white/35">Explore</p>
            <Link href="/" className="text-sm text-white/70 transition-colors hover:text-white">Home</Link>
            <Link href="/#films" className="text-sm text-white/70 transition-colors hover:text-white">All Films</Link>
            <Link href="/contact" className="text-sm text-white/70 transition-colors hover:text-white">Contact</Link>
          </nav>

          <div className="flex flex-col gap-2.5">
            <p className="mb-1 text-[10px] uppercase tracking-[0.25em] text-white/35">Contact</p>
            {contactEmail && (
              <a href={`mailto:${contactEmail}`} className="text-sm text-white/70 transition-colors hover:text-white">
                {contactEmail}
              </a>
            )}
            <div className="mt-2 flex flex-wrap gap-3">
              {Object.entries(socials)
                .filter(([, url]) => Boolean(url))
                .map(([label, url]) => (
                  <a
                    key={label}
                    href={url}
                    data-track="social_click"
                    data-platform={label.toLowerCase()}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-xs uppercase tracking-[0.16em] text-white/50 transition-colors hover:text-white"
                  >
                    {label}
                  </a>
                ))}
            </div>
          </div>
        </div>

        <div className="rule-red mt-12" />
        <div className="mt-6 flex flex-col items-start justify-between gap-2 text-[11px] text-white/30 sm:flex-row">
          <div className="flex flex-wrap gap-2">
            <Link href="/privacy">Privacy Policy</Link><Link href="/terms">Terms &amp; Conditions</Link>
            {(collectAnalytics || process.env.NODE_ENV === "development") && <AnalyticsConsent preview={!collectAnalytics} />}
            <Link href="/contact?topic=site-issue#contact">Report a site issue</Link>
            <CleanMode />
          </div>
          <p>© 2027 Framecrest Studios. All rights reserved.</p>
          <p>
            Made with care for original storytelling. <span className="text-white/20">TM</span>
          </p>
        </div>
      </div>
    </footer>
  );
}