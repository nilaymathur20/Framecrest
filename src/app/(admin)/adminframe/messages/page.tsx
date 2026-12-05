import { getMessagesForAdmin } from "@/lib/admin-data";
import { Inbox } from "@/components/admin/Inbox";
import { requireAdminPage } from "@/lib/admin-page-guard";

export const metadata = { title: "Messages — Admin" };
export const instant = false;

export default async function AdminMessagesPage() {
  await requireAdminPage();
  const messages = await getMessagesForAdmin();
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-2xl font-semibold">Messages</h1>
      <Inbox messages={(messages ?? []).map((message) => ({ ...message, createdAt: message.createdAt.toISOString() }))} />
    </div>
  );
}
