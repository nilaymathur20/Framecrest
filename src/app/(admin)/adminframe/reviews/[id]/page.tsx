import { notFound } from "next/navigation";
import { ReviewDetail } from "@/components/admin/ReviewModeration";
import { adminReviewDetail, adminReviewList } from "@/lib/admin-reviews";
import { requireAdminPage } from "@/lib/admin-page-guard";
import { ReviewError } from "@/lib/reviews";

export const instant = false;
export const metadata = { title: "Review detail · Admin" };
export default async function ReviewPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage();
  const { id } = await params;
  const filters = Object.fromEntries(Object.entries(await searchParams).filter((entry): entry is [string, string] =>
    typeof entry[1] === "string" && Boolean(entry[1])));
  const data = await adminReviewDetail(id).catch((error: unknown) => {
    if (error instanceof ReviewError && error.status === 404) notFound();
    throw error;
  });
  const listed = await adminReviewList(filters).catch(() => null);
  const position = listed?.rows.findIndex((row) => row.id === id) ?? -1;
  return <ReviewDetail key={id} data={data} previous={position > 0 ? listed?.rows[position - 1]?.id : undefined}
    next={position >= 0 ? listed?.rows[position + 1]?.id : undefined} />;
}
