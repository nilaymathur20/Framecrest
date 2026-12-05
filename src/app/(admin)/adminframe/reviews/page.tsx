import { ReviewQueue } from "@/components/admin/ReviewModeration";
import { adminReviewList } from "@/lib/admin-reviews";
import { requireAdminPage } from "@/lib/admin-page-guard";

export const instant = false;
export const metadata = { title: "Reviews · Admin" };
export default async function ReviewsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const filters = Object.fromEntries(Object.entries(await searchParams).filter((entry): entry is [string, string] =>
    typeof entry[1] === "string" && Boolean(entry[1])));
  const data = await adminReviewList(filters).catch((error: unknown) => {
    if (error instanceof Error && error.name === "ZodError") return null;
    throw error;
  });
  if (!data) return <p>Invalid filters. <a className="underline" href="/adminframe/reviews">Reset filters</a></p>;
  return <ReviewQueue key={JSON.stringify(filters)} data={data} filters={filters} />;
}
