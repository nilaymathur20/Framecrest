import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://framecreststudios.com";
  return { rules: { userAgent: "*", allow: "/", disallow: ["/adminframe", "/api/"] }, sitemap: new URL("/sitemap.xml", site).href };
}
