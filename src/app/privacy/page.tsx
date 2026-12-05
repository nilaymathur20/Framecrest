import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";

const title = "Privacy Policy";
const description = "How Framecrest Studios handles contact messages, applications, reviews, and optional analytics.";
export const metadata: Metadata = {
  title, description, alternates: { canonical: "/privacy" },
  openGraph: { title, description, url: "/privacy", images: ["/brand/social-preview.jpg"] },
  twitter: { card: "summary_large_image", title, description, images: ["/brand/social-preview.jpg"] },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>This policy explains how Framecrest Studios uses information submitted through this website.</p>
      <h2>Messages you send</h2>
      <p>When you use the contact form, we store your name, email address, subject, message, and submission time. Studio staff with admin access use that information to review your enquiry, respond, and follow up. Please leave out sensitive or confidential material that is unrelated to your enquiry.</p>
      <h2>Hiring applications</h2>
      <p>Applications include your contact details, work history, role-specific answers, and any files you choose to submit. Studio reviewers use this information to consider you for work. Rejected and archived applications are scheduled for deletion after the period shown in the application form. Contact the studio to request earlier deletion. When enabled, a spam verification service checks application requests, and an email delivery service sends application confirmations.</p>
      <h2>Film reviews and replies</h2>
      <p>Your display name, ratings, review text, and replies may appear publicly. This browser stores a random ID and your display name so you can manage your posts and votes. We store a keyed hash of the ID, and may hash the network address supplied by our host to enforce abuse limits and blocks. The review database does not store raw network addresses or require an email address. Spam checks may be handled by Cloudflare Turnstile. Use the <Link href="/contact#contact">contact form</Link> to request removal.</p>
      <h2 id="analytics">Cookie settings and analytics</h2>
      <p>Clean mode stores a display preference in your browser. Studio staff use a sign-in cookie to access the admin panel. A preference cookie remembers your analytics choice for up to 180 days. The analytics collector does not use cookies to identify individual visitors.</p>
      <p>We measure public page views, broad traffic sources and device categories, film interactions, and successful contact submissions. Where the host supplies a network address, the collector combines it with browser information to create a daily pseudonymous key. The key changes each day. The analytics database does not store the raw network address, full referrer URLs, or contact form contents.</p>
      <p>Analytics is off until you allow it. Change or withdraw your choice using Cookie settings in the footer. Do Not Track and Global Privacy Control keep analytics off even if you previously allowed it. Event-level records are retained for 90 days by default. Daily totals may be kept longer.</p>
      <h2>Hosting and retention</h2>
      <p>Hosting and database services process website requests and store site data. Contact submissions remain in the studio inbox until studio staff delete them. Contact us if you would like information about a particular submission, including how long it will be kept.</p>
      <h2>Privacy enquiries</h2>
      <p>Use the <Link href="/contact">contact page</Link> to ask about your information, request a correction or deletion, or raise a privacy concern.</p>
    </LegalPage>
  );
}
