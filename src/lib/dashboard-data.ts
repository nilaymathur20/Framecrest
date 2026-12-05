import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/require-admin";

export async function getDashboardData() {
  const auth = await requireAdmin();
  if (auth instanceof Response) return null;
  const [total, upcoming, released, drafts, unread, recentMessages, recentFilms, about, settings] = await Promise.all([
    db.film.count(),
    db.film.count({ where: { status: "upcoming", published: true } }),
    db.film.count({ where: { status: "released", published: true } }),
    db.film.count({ where: { published: false } }),
    db.message.count({ where: { read: false } }),
    db.message.findMany({ orderBy: { createdAt: "desc" }, take: 5 }),
    db.film.findMany({ orderBy: { updatedAt: "desc" }, take: 5 }),
    db.about.findUnique({ where: { id: "singleton" }, select: { body: true } }),
    db.settings.findUnique({ where: { id: "singleton" }, select: { socialLinks: true } }),
  ]);
  return { total, upcoming, released, drafts, unread, recentMessages, recentFilms,
    aboutReady: Boolean(about?.body), socialReady: Object.values(settings?.socialLinks ?? {}).some(Boolean) };
}
