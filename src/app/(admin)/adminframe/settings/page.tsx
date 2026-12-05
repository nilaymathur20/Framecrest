import Link from "next/link";
import { getSettingsForAdmin } from "@/lib/admin-data";
import { defaultTagline } from "@/components/about-defaults";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { requireAdminPage } from "@/lib/admin-page-guard";


export const metadata = { title: "Settings — Admin" };

export const instant = false;

export default async function AdminSettingsPage() {
  await requireAdminPage();
  const settings = await getSettingsForAdmin();
  if (!settings) return <p className="text-sm text-white/50">Not signed in.</p>;

  const socials = (settings.socialLinks ?? {}) as Record<string, string>;

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-2xl font-medium text-white">Settings</h1>
      <div className="flex flex-wrap gap-3"><Link className="brut-toggle mt-3" href="/adminframe/settings/hiring">Hiring settings</Link><Link className="brut-toggle mt-3" href="/adminframe/settings/reviews">Review settings</Link></div>
      <p className="mt-1 text-sm text-white/45">Contact email and social links shown across the site.</p>

      <div className="mt-8 rounded-sm border border-white/10 p-6">
        <SettingsForm tagline={settings?.tagline ?? defaultTagline}
          contactEmail={settings.contactEmail ?? ""}
          socialLinks={socials}
        />
      </div>
    </div>
  );
}