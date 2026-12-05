import { Suspense } from "react";
import type { Metadata } from "next";
import { PublicHeader } from "@/components/PublicHeader";
import { Footer } from "@/components/Footer";
import { HiringChoices } from "@/components/HiringChoices";
import { LandingContact } from "@/components/LandingContact";
import { fetchSettings } from "@/components/data";
import { publicHiring } from "@/lib/hiring-config";

const title = "Contact and Hiring";
const description = "Contact Framecrest Studios or apply to join the studio as a crew member or creative collaborator.";
export const metadata: Metadata = {
  title, description, alternates: { canonical: "/contact" },
  openGraph: { title, description, url: "/contact", images: ["/brand/social-preview.jpg"] },
  twitter: { card: "summary_large_image", title, description, images: ["/brand/social-preview.jpg"] },
};
export const instant = false;

export default async function ContactPage() {
  const [settings, hiring] = await Promise.all([fetchSettings(), publicHiring()]);
  const email = settings?.contactEmail ?? "hello@framecreststudios.com";
  return (
    <>
      <PublicHeader />
      <main className="contact-page flex-1">
        <header className="mx-auto max-w-6xl px-6 pt-12">
          <h1 id="contact-title" className="giant misprint">Contact</h1>
          <p className="mt-4 text-lg">Let’s make something.</p>
        </header>
        <Suspense fallback={<p className="mx-auto max-w-6xl px-6 py-10">Loading hiring options…</p>}>
          <HiringChoices settings={hiring} email={email} />
        </Suspense>
        <LandingContact settings={settings} />
        <section aria-labelledby="review-info" className="mx-auto max-w-6xl px-6 pb-16">
          <h2 id="review-info" className="giant mb-3 text-3xl">How we review</h2>
          <ol className="ml-5 list-decimal space-y-2">
            <li>After you apply, save the reference number shown on screen.</li>
            <li>Studio staff review your application against upcoming project needs.</li>
            <li>If there’s a match, the studio will contact you directly. Timing varies by project.</li>
          </ol>
          <details className="mt-5 border-2 border-white p-3">
            <summary className="min-h-11 cursor-pointer py-2">Can I apply for another role?</summary>
            <p>Yes, if it’s a different role. Use the same contact email so reviewers can see your earlier applications.</p>
          </details>
        </section>
      </main>
      <Footer settings={settings} />
    </>
  );
}
