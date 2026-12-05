import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";

const title = "Website Terms & Conditions";
const description = "Terms for browsing, contacting, and posting reviews on the Framecrest Studios website.";
export const metadata: Metadata = {
  title, description, alternates: { canonical: "/terms" },
  openGraph: { title, description, url: "/terms", images: ["/brand/social-preview.jpg"] },
  twitter: { card: "summary_large_image", title, description, images: ["/brand/social-preview.jpg"] },
};

export default function TermsPage() {
  return (
    <LegalPage title="Website Terms of Use">
      <p>This website presents Framecrest Studios, its film catalogue, and ways to contact the studio.</p>
      <h2>Using the site</h2>
      <p>You may browse and share links to public pages. Use the contact form for genuine enquiries or site feedback. Do not send spam or harmful material, disrupt the service, or attempt to access private areas.</p>
      <h2>Reviews and applications</h2>
      <p>Submit accurate information when applying for work. When posting a review, share your own experience, mark spoilers, and keep private information out of public comments. The studio may hide or remove spam, harassment, and other content that violates the review guidelines.</p>
      <h2>Film materials and branding</h2>
      <p>Films, images, and marks belong to their respective rights holders. Contact the studio if you want to license material or use it beyond what applicable law permits.</p>
      <h2>Availability and external links</h2>
      <p>Film details and release plans can change. External viewing or social links are operated by their respective services and may have their own terms and privacy practices.</p>
      <h2>Questions</h2>
      <p>Use the <Link href="/contact">contact page</Link> for questions about these terms, permissions, or website issues.</p>
    </LegalPage>
  );
}
