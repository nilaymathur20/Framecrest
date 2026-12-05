import Link from "next/link";
import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/admin-page-guard";
import { db } from "@/lib/db";
import { applicationOrder, applicationStats, applicationWhere, listApplicationSelect, pageSize, parseApplicationFilters } from "@/lib/application-review";
import { applicationStatuses, craftExperience, creativeExperience, statusLabel, travel } from "@/lib/hiring-shared";
import { hiringRoles, hiringSettings } from "@/lib/hiring-config";
import { ApplicationTable } from "@/components/admin/ApplicationTable";

export const metadata: Metadata = { title: "Applications" };
export const instant = false;
const path = "/adminframe/applications";

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const parsed = parseApplicationFilters(await searchParams);
  const filters = parsed.success ? parsed.data : { sort: "newest" as const, page: 1 };
  const where = applicationWhere(filters);
  const [stats, settings, roles, total, rows] = await Promise.all([
    applicationStats(), hiringSettings(), hiringRoles(), db.application.count({ where }),
    db.application.findMany({ where, orderBy: applicationOrder(filters.sort), select: listApplicationSelect, skip: (filters.page - 1) * pageSize, take: pageSize }),
  ]);
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value !== undefined) query.set(key, String(value));
  function link(change: Record<string, string | undefined>) {
    const updated = new URLSearchParams(query);
    updated.delete("page");
    for (const [key, value] of Object.entries(change)) { if (value) updated.set(key, value); else updated.delete(key); }
    return `${path}?${updated}`;
  }
  return <section className="mx-auto max-w-7xl">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h1>Applications</h1>
      <div className="flex flex-wrap gap-2">
        <Link href="/adminframe/settings/hiring" className="brut-toggle">Hiring settings</Link>
        <a href={`/api/admin/applications/export?${query}`} className="brut-toggle">Export CSV</a>
      </div>
    </header>
    {!parsed.success && <p role="status" className="mt-3 text-sm">Filters were invalid. Showing all applications.</p>}
    <nav aria-label="Application type" className="my-3 flex flex-wrap gap-2">
      {[["All", undefined, stats.totals.CREW + stats.totals.TEAM], ["Crew", "CREW", stats.totals.CREW], ["Team", "TEAM", stats.totals.TEAM]].map(([label, type, count]) =>
        <Link key={label} href={link({ type: typeof type === "string" ? type : undefined })}
          aria-current={filters.type === type ? "page" : undefined} className="brut-toggle">{label} {count}</Link>)}
    </nav>
    <nav aria-label="Review status" className="my-3 flex flex-wrap gap-2">
      <Link href={link({ status: undefined })} className="brut-toggle" aria-current={!filters.status ? "page" : undefined}>All statuses</Link>
      {applicationStatuses.map((status) => (
        <Link key={status} href={link({ status })} aria-current={filters.status === status ? "page" : undefined} className="brut-toggle">
          {statusLabel(status)} {stats.groups.filter((item) => item.status === status && (!filters.type || filters.type === item.type)).reduce((total, item) => total + item.count, 0)}
        </Link>
      ))}
    </nav>
    <form action={path} className="admin-panel grid gap-3 p-3">
      {filters.type && <input type="hidden" name="type" value={filters.type} />}
      {filters.status && <input type="hidden" name="status" value={filters.status} />}
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid min-w-0 flex-1 gap-1 text-sm">Search<input name="q" className="admin-input" defaultValue={filters.q} placeholder="Name, role, city or reference" maxLength={120} /></label>
        <label className="grid gap-1 text-sm">Sort<select name="sort" className="admin-input" defaultValue={filters.sort}>
          <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="rating">Rating</option><option value="name">Name</option>
        </select></label>
        <button type="submit" className="brut-toggle">Apply filters</button>
      </div>
      <details open={Boolean(filters.role || filters.city || filters.rating || filters.assignedTo || filters.from || filters.to || filters.experience || filters.travel) || undefined}>
        <summary className="min-h-11 cursor-pointer py-2">More filters</summary>
        <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
          <label className="grid gap-1 text-sm">Role<input name="role" className="admin-input" defaultValue={filters.role} list="hiring-role-filters" maxLength={120} /></label>
          <datalist id="hiring-role-filters">{[...new Set([...roles.CREW, ...roles.TEAM].map(({ name }) => name))].map((name) => <option key={name} value={name} />)}</datalist>
          <label className="grid gap-1 text-sm">City<input name="city" className="admin-input" defaultValue={filters.city} maxLength={140} /></label>
          <label className="grid gap-1 text-sm">Experience<select name="experience" className="admin-input" defaultValue={filters.experience ?? ""}><option value="">Any</option>
            {[...craftExperience, ...creativeExperience].map((value) => <option key={value}>{value}</option>)}</select></label>
          <label className="grid gap-1 text-sm">Travel<select name="travel" className="admin-input" defaultValue={filters.travel ?? ""}><option value="">Any</option>
            {travel.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label className="grid gap-1 text-sm">Rating<select name="rating" className="admin-input" defaultValue={filters.rating ?? ""}><option value="">Any</option>
            {[1, 2, 3, 4, 5].map((value) => <option key={value}>{value}</option>)}</select></label>
          <label className="grid gap-1 text-sm">Reviewer<select name="assignedTo" className="admin-input" defaultValue={filters.assignedTo ?? ""}>
            <option value="">Any</option><option value="unassigned">Unassigned</option>{settings.reviewers.map((name) => <option key={name}>{name}</option>)}</select></label>
          <label className="grid gap-1 text-sm">From<input name="from" type="date" className="admin-input min-w-0" defaultValue={filters.from} /></label>
          <label className="grid gap-1 text-sm">To<input name="to" type="date" className="admin-input min-w-0" defaultValue={filters.to} /></label>
        </div>
        <button type="submit" className="brut-toggle mt-3">Apply filters</button>
      </details>
    </form>
    <ApplicationTable key={query.toString()} rows={rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }))} reviewers={settings.reviewers} query={query.toString()} />
    <nav aria-label="Application pages" className="mt-4 flex flex-wrap items-center gap-2">
      {filters.page > 1 && <Link className="brut-toggle" href={link({ page: String(filters.page - 1) })}>Previous page</Link>}
      <p className="text-sm">{total} matching {total === 1 ? "application" : "applications"}</p>
      {filters.page * pageSize < total && <Link className="brut-toggle" href={link({ page: String(filters.page + 1) })}>Next page</Link>}
    </nav>
  </section>;
}
