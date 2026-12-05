import type { Metadata, Viewport } from "next";
import { Anton, Cinzel, Instrument_Sans, Kaushan_Script, Playfair_Display, Space_Mono, Special_Elite } from "next/font/google";
import "./globals.css";
import "./standalone.css";

const giant = Anton({ subsets: ["latin"], weight: "400", variable: "--font-anton", display: "swap" });
const mono = Space_Mono({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-space-mono", display: "swap" });
const typewriter = Special_Elite({ subsets: ["latin"], weight: "400", variable: "--font-special-elite", display: "swap" });

// Elegant serif display for headings (Cinzel echoes the logo's carved capitals).
const display = Cinzel({
  subsets: ["latin"],
  variable: "--font-display-next",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

// Clean sans for body and UI (Inter).
const sans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-sans-next",
  display: "swap",
});

// Handwritten-style signature under the founder's name.
const signature = Kaushan_Script({
  subsets: ["latin"],
  variable: "--font-signature-next",
  display: "swap",
  weight: ["400"],
});

const editorial = Playfair_Display({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-editorial-next" });

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://framecreststudios.com";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  },
  title: {
    default: "Framecrest Studios — Independent Film Production",
    template: "%s · Framecrest Studios",
  },
  description:
    "Framecrest Studios is an independent film production company producing short films, micro dramas, and feature films and web series.",
  openGraph: {
    type: "website",
    images: [{ url: "/brand/social-preview.jpg", width: 1200, height: 630, alt: "Framecrest Studios wordmark on black" }],
    siteName: "Framecrest Studios",
    title: "Framecrest Studios — Independent Film Production",
    description:
      "Original ideas, compelling narratives, and visually captivating filmmaking.",
  },
  twitter: { card: "summary_large_image", images: ["/brand/social-preview.jpg"] },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#000000",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${sans.variable} ${signature.variable} ${editorial.variable} ${giant.variable} ${mono.variable} ${typewriter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-black text-white font-sans">
        {children}
      </body>
    </html>
  );
}