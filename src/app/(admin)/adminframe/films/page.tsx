import type { Metadata } from "next";
import { getAdminFilms } from "@/lib/admin-films-data";
import { requireAdminPage } from "@/lib/admin-page-guard";
import { FilmsTable } from "@/components/admin/FilmsTable";
import { NewFilmLink } from "@/components/admin/NewFilmLink";

export const metadata: Metadata = { title: "Films — Admin" };

export const instant = false;

/**
 * Admin films table (the plan's /adminframe/films).
 *
 * Lists every film (including drafts) with tabs, search, sort and row
 * actions. Draft/published is the visibility flag; status is upcoming or
 * released. Add/edit/duplicate/delete are handled by the linked pages and
 * this table's row menu.
 */
export default async function AdminFilmsPage() {
  await requireAdminPage();
  const films = await getAdminFilms();

  if (!films) {
    return <p className="text-sm text-white/50">Not signed in.</p>;
  }

  const drafts = films.filter((f) => !f.published).length;

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-medium text-white">Films</h1>
          <p className="mt-1 text-sm text-white/45">
            {films.length} film{films.length === 1 ? "" : "s"} · {drafts} draft
            {drafts === 1 ? "" : "s"}
          </p>
        </div>
        <NewFilmLink />
      </div>

      <div className="mt-6">
        <FilmsTable films={films} />
      </div>
    </div>
  );
}