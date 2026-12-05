import type { NextConfig } from "next";

const configuredImageBase = process.env.S3_PUBLIC_BASE_URL;
const imageUrl = configuredImageBase ? new URL(configuredImageBase) : null;
if (imageUrl && (!["http:", "https:"].includes(imageUrl.protocol) || imageUrl.username || imageUrl.password || imageUrl.search || imageUrl.hash)) {
  throw new Error("S3_PUBLIC_BASE_URL must be a public HTTP(S) base URL without credentials, query parameters, or a fragment.");
}
const imageBase = imageUrl?.href.replace(/\/+$/, "");
const imagePattern = imageBase ? new URL(imageBase + "/**") : null;

const development = process.env.NODE_ENV !== "production";
const contentSecurityPolicy = [
  "default-src 'self'",
  "frame-src https://challenges.cloudflare.com",
  `script-src 'self' https://challenges.cloudflare.com 'unsafe-inline'${development ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https: http:",
  `connect-src 'self' https:${development ? " http: ws: wss:" : ""}`,
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const nextConfig: NextConfig = {
  devIndicators: false,
  env: { NEXT_PUBLIC_IMAGE_BASE_URL: imageBase ?? "" },
  images: { formats: ["image/avif", "image/webp"], remotePatterns: imagePattern ? [imagePattern] : [] },
  cacheComponents: true,
  async headers() {
    return [
      { source: "/:path*", headers: [
        { key: "Content-Security-Policy", value: contentSecurityPolicy },
        ...(!development && process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://") && process.env.ENFORCE_HTTPS !== "0"
          ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ] },
      { source: "/adminframe/:path*", headers: [
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ] },
    ];
  },
  partialPrefetching: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
