import Link from "next/link";
import { ReviewSettingsForm } from "@/components/admin/ReviewModeration";
import { requireAdminPage } from "@/lib/admin-page-guard";
import { reviewConfig } from "@/lib/reviews";

export const instant = false;
export const metadata = { title: "Review settings · Admin" };
export default async function ReviewSettingsPage() {
  await requireAdminPage();
  return <div className="mx-auto max-w-3xl space-y-5">
    <Link href="/adminframe/reviews" className="review-control">← Reviews</Link>
    <h1 className="giant text-5xl">Review settings</h1>
    <ReviewSettingsForm settings={await reviewConfig()} />
  </div>;
}
