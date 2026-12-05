import type { Metadata } from "next";
import { fetchAbout, fetchFeaturedFilm, fetchFilms, fetchSettings } from "@/components/data";
import { HomeSections } from "@/components/HomeSections";
import { AllFilmsExplorer } from "@/components/AllFilmsExplorer";
import Link from "next/link";
import { AboutSection } from "@/components/AboutSection";
import { PublicHeader } from "@/components/PublicHeader";
import { previewUpcoming, previewReleased } from "@/components/preview-films";
import { defaultAbout } from "@/components/about-defaults";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function HomePage() {
  const preview = process.env.NODE_ENV === "development" && process.env.FRAMECREST_PREVIEW === "1";
  const [films, about, settings, featured] = preview
    ? [[...previewUpcoming, ...previewReleased], null, null, previewUpcoming[0]] as const
    : await Promise.all([
        fetchFilms(),
        fetchAbout(),
        fetchSettings(),
        fetchFeaturedFilm(),
      ]);

  const aboutData = about ?? {
    id: "singleton",
    ...defaultAbout,
    updatedAt: "",
  };

  return (
    <>
      <PublicHeader />
      <main className="flex-1">
        <HomeSections
          featured={featured}
          preview={preview}
          tagline={settings?.tagline}
        />
        <AllFilmsExplorer films={films} />
        <AboutSection about={aboutData} />
        <section id="contact" className="mx-auto flex max-w-6xl scroll-mt-24 flex-wrap items-center justify-between gap-3 px-6 py-10">
          <h2 className="giant text-3xl">Work with us</h2>
          <Link href="/contact" className="brut-toggle">Contact Framecrest</Link>
        </section>
      </main>
      <Footer settings={settings} />
    </>
  );
}
