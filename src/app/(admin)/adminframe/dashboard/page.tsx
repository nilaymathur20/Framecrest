import Link from "next/link";
import { analyticsRange, getReport, summarize } from "@/lib/analytics-report";
import { applicationStats } from "@/lib/application-review";
import { adminReviewStats } from "@/lib/admin-reviews";
import { db } from "@/lib/db";
import { getDashboardData } from "@/lib/dashboard-data";
import { requireAdminPage } from "@/lib/admin-page-guard";

export const metadata = { title: "Dashboard — Admin" };
export const instant = false;

export default async function DashboardPage() {
  await requireAdminPage();
  const [data, analytics, hiring, oldest, reviews] = await Promise.all([
    getDashboardData(), getReport(analyticsRange({ period: "7d" })!).then(summarize).catch(() => null),
    applicationStats(),
    db.application.findMany({ where: { status: "NEW" }, orderBy: { createdAt: "asc" }, take: 5, select: { id: true, name: true, type: true, primaryRole: true } }),
    adminReviewStats(),
  ]);
  if (!data) return null;

  const stats = [
    ["Total films", data.total, "/adminframe/films"],
    ["Upcoming", data.upcoming, "/adminframe/films?tab=upcoming"],
    ["Released", data.released, "/adminframe/films?tab=released"],
    ["Unread messages", data.unread, "/adminframe/messages"],
    ["Reviews this week", reviews.recent, "/adminframe/reviews"],
    ["Average film rating", reviews.average === null ? "—" : reviews.average.toFixed(1) + " / 5", "/adminframe/reviews?status=PUBLISHED"],
    ["Reviews and replies awaiting moderation", reviews.waiting, "/adminframe/reviews?status=PENDING"],
  ] as const;
  const latest = data.recentFilms[0];
  const setup = [
    ["Add your first film", data.total > 0, "/adminframe/films/new"],
    ["Write your About text", data.aboutReady, "/adminframe/about"],
    ["Add your social links", data.socialReady, "/adminframe/settings"],
  ] as const;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <Link href="/adminframe/analytics" className="brut-toggle">Site analytics</Link>
      </div>
      {analytics && <p className="mt-3 text-sm text-white/75">Last 7 days · {analytics.views.toLocaleString("en-IN")} page views · {analytics.opens.toLocaleString("en-IN")} film opens</p>}
      <div className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map(([label, count, href]) => (
          <Link key={label} href={href} className="admin-panel stat-block flex min-h-24 flex-col justify-between p-4 hover:bg-admin-raised">
            <span className="text-sm text-white/70">{label}</span><strong className="text-3xl">{count}</strong>
          </Link>
        ))}
      </div>
      <section className="admin-panel mt-5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">New applications · {hiring.newCount}</h2>
          <Link href="/adminframe/applications?status=NEW" className="brut-toggle">Review applications</Link>
        </div>
        <p className="text-sm text-white/75">{hiring.fresh.CREW} Crew · {hiring.fresh.TEAM} Team</p>
        {oldest.length > 0 && <ul className="mt-3 divide-y divide-white/25">
          {oldest.map((item) => <li key={item.id}><Link prefetch={false} className="flex min-h-11 items-center break-words text-sm underline"
            href={`/adminframe/applications/${item.id}?status=NEW&sort=oldest`}>{item.name} · {item.primaryRole}</Link></li>)}
        </ul>}
      </section>
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <section className="admin-panel p-4 sm:p-5">
          <h2 className="text-lg font-semibold">{latest ? "Latest film" : "Get started"}</h2>
          {latest ? (
            <>
              {latest.thumbnail1 && <img src={latest.thumbnail1} alt="" loading="lazy" className="mt-4 aspect-video w-full rounded-lg object-cover" />}
              <div className="mt-3 flex items-center justify-between gap-2">
                <div><strong>{latest.title}</strong><p className="text-sm capitalize text-white/65">{latest.status} · {latest.published ? "Published" : "Draft"}</p></div>
                <Link href={`/adminframe/films/${latest.id}`} className="flex min-h-11 items-center px-3 text-sm">Edit</Link>
              </div>
              {data.recentFilms.length > 1 && (
                <ul className="mt-2 divide-y divide-white/10">
                  {data.recentFilms.slice(1).map((film) => <li key={film.id}><Link className="flex min-h-11 items-center text-sm text-white/75" href={`/adminframe/films/${film.id}`}>{film.title}</Link></li>)}
                </ul>
              )}
              {data.drafts > 0 && <Link className="mt-2 flex min-h-11 items-center text-sm text-warning" href="/adminframe/films?tab=drafts">{data.drafts} drafts</Link>}
            </>
          ) : <ul className="mt-3 space-y-1">{setup.map(([label, done, href]) => (
            <li key={label}><Link href={href} className="flex min-h-11 items-center gap-2 text-sm"><span className={done ? "text-success" : "text-white/60"} aria-label={done ? "Complete" : "Incomplete"}>{done ? "✓" : "○"}</span>{label}</Link></li>
          ))}</ul>}
        </section>
        <section className="admin-panel p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Recent messages</h2>
            <Link href="/adminframe/messages" className="flex min-h-11 items-center text-sm text-white/75">Open inbox</Link>
          </div>
          {data.recentMessages.length ? <ul className="divide-y divide-white/10">{data.recentMessages.map((message) => (
            <li key={message.id}><Link className="flex min-h-11 items-center justify-between gap-3 py-3 text-sm" href={`/adminframe/messages?message=${message.id}`}>
              <span className="min-w-0 truncate">{!message.read && <span aria-label="Unread" className="mr-2 inline-block size-2 rounded-full bg-red-bright" />}
                {message.subject || message.name}</span>
              <time dateTime={message.createdAt.toISOString()} className="text-xs text-white/65">{message.createdAt.toISOString().slice(0, 10)}</time>
            </Link></li>
          ))}</ul> : <p className="py-4 text-sm text-white/65">No messages yet.</p>}
        </section>
      </div>
    </div>
  );
}
