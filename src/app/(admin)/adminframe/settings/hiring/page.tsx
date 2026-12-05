import Link from "next/link";
import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/admin-page-guard";
import { hiringRoles, hiringSettings, hiringVerificationAvailable } from "@/lib/hiring-config";
import { hiringEmailAvailable } from "@/lib/hiring-email";
import { HiringSettingsForm } from "@/components/admin/HiringSettingsForm";

export const metadata: Metadata = { title: "Hiring settings" };
export const instant = false;

export default async function HiringSettingsPage() {
  await requireAdminPage();
  const [settings, roles] = await Promise.all([hiringSettings(), hiringRoles()]);
  return <section className="mx-auto max-w-4xl">
    <Link href="/adminframe/applications" className="mb-3 inline-flex min-h-11 items-center underline">Applications</Link>
    <h1 className="mb-5">Hiring settings</h1>
    <HiringSettingsForm settings={settings} roles={roles} emailAvailable={hiringEmailAvailable()} verificationAvailable={hiringVerificationAvailable()} />
  </section>;
}
