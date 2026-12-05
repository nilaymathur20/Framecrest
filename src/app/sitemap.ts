import { fetchFilms } from "@/components/data";
import type { MetadataRoute } from "next";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://framecreststudios.com";
  const films = await fetchFilms();
  return ["/", "/contact", "/privacy", "/terms", ...films.map(({ slug }) => "/films/" + encodeURIComponent(slug))].map((path) => ({ url: new URL(path, site).href }));
}
