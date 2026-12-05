import { ReportsQueue } from "@/components/admin/ReviewModeration";
import { requireAdminPage } from "@/lib/admin-page-guard";
import { db } from "@/lib/db";

export const instant = false;
export const metadata = { title: "Review reports · Admin" };
export default async function ReportsPage() {
  await requireAdminPage();
  const [reports, blocks] = await Promise.all([
    db.reviewReport.findMany({ where: { resolved: false }, orderBy: { createdAt: "desc" }, take: 100,
      select: { id: true, reason: true, note: true, reviewId: true, reply: { select: { reviewId: true } } } }),
    db.visitorBlock.findMany({ where: { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }, orderBy: { createdAt: "desc" }, take: 100,
      select: { id: true, kind: true, expiresAt: true } }),
  ]);
  return <ReportsQueue reports={reports} blocks={blocks} />;
}
