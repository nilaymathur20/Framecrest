import { getAboutForAdmin } from "@/lib/admin-data";
import { defaultAbout } from "@/components/about-defaults";
import { AboutForm } from "@/components/admin/AboutForm";
import { requireAdminPage } from "@/lib/admin-page-guard";


export const metadata = { title: "About — Admin" };

export const instant = false;

export default async function AdminAboutPage() {
  await requireAdminPage();
  const about = await getAboutForAdmin();

  return (
    <div className="mx-auto max-w-7xl">
      <h1 className="font-display text-2xl font-medium text-white">About / Founder</h1>
      <p className="mt-1 text-sm text-white/45">
        Edits the founder section shown on the home page.
      </p>

      <div className="mt-8">
        <AboutForm about={about ? {
          heading: about.heading, founderName: about.founderName, role: about.role,
          body: about.body, quote: about.quote, photoUrl: about.photoUrl,
        } : defaultAbout} />
      </div>
    </div>
  );
}