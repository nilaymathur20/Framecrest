import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/require-admin";

export async function getAboutForAdmin() {
  const auth = await requireAdmin();
  if (auth instanceof Response) return null;
  return db.about.findUnique({ where: { id: "singleton" } });
}

export async function getSettingsForAdmin() {
  const auth = await requireAdmin();
  if (auth instanceof Response) return null;
  return db.settings.findUnique({ where: { id: "singleton" } });
}

export async function getMessagesForAdmin() {
  const auth = await requireAdmin();
  if (auth instanceof Response) return null;
  return db.message.findMany({ orderBy: { createdAt: "desc" } });
}