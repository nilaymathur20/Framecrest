import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";
import { fetchSettings } from "@/components/data";
import { FilmStills } from "@/components/FilmStills";
import { FilmReviews } from "@/components/FilmReviews";
import { FilmPageLinks } from "@/components/FilmPageLinks";
import { PublicHeader } from "@/components/PublicHeader";
import { Footer } from "@/components/Footer";
import { db } from "@/lib/db";
import { reviewSummary } from "@/lib/reviews";

export const instant = false;

async function filmPageData(slug: string) {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  cacheTag("films", "film-reviews");
  const film = await db.film.findFirst({ where: { slug, published: true } });
  if (!film) return null;
  return { film, summary: await reviewSummary(film) };
}
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await filmPageData((await params).slug);
  if (!data) return {};
  const { film } = data;
  const path = "/films/" + encodeURIComponent(film.slug);
  const description = film.description.trim().slice(0, 155) || `Explore ${film.title} from Framecrest Studios.`;
  const image = film.thumbnail1.split("#", 1)[0] || "/brand/social-preview.jpg";
  return { title: film.title, description, alternates: { canonical: path },
    openGraph: { title: film.title, description, url: path, images: [{ url: image, alt: film.title }] },
    twitter: { card: "summary_large_image", title: film.title, description, images: [image] } };
}

export default async function FilmPage({ params }: Props) {
  const [data, settings] = await Promise.all([params.then(({ slug }) => filmPageData(slug)), fetchSettings()]);
  if (!data) notFound();
  const { film, summary } = data;
  return <>
    <PublicHeader />
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-9 sm:px-7">
      <header className="space-y-4">
        <a href="/#films" className="review-control inline-flex items-center">← All films</a>
        <p className="uppercase">{film.status === "released" ? "Released" : "Upcoming"}{film.releaseYear ? " · " + film.releaseYear : ""}</p>
        <h1 className="film-page-title giant">{film.title}</h1>
      </header>
      {film.thumbnail1 && <div className="relative aspect-video overflow-hidden border-4 border-white">
        <FilmStills first={film.thumbnail1} second={film.thumbnail2} alt={`Still from ${film.title}`} priority sizes="(max-width: 1152px) 100vw, 1152px" />
      </div>}
      <dl className="review-box grid gap-4 sm:grid-cols-2">
        {([["Director", film.director], ["Writer", film.writer], ["Genre", film.genres.join(", ")], ["Cast", film.cast.join(", ")]]).filter(([, value]) => value)
          .map(([label, value]) => <div key={label}><dt className="font-bold">{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <p className="whitespace-pre-wrap">{film.description}</p>
      <FilmPageLinks slug={film.slug} trailer={film.trailerUrl} watch={film.watchUrl} />
      <FilmReviews slug={film.slug} initial={summary} />
    </main>
    <Footer settings={settings} />
  </>;
}
