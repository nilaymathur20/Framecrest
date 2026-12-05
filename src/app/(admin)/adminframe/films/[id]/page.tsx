import { FilmForm } from "@/components/admin/FilmForm";
import { getFilmById } from "@/lib/admin-films-data";
import { requireAdminPage } from "@/lib/admin-page-guard";


export const metadata = { title: "Edit film — Admin" };

export const instant = false;

export default async function EditFilmPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const film = await getFilmById(id);

  if (!film) {
    return (
      <p className="text-sm text-white/50">
        Film not found. <a href="/adminframe/films" className="underline">Back to films</a>
      </p>
    );
  }

  return (
    <div className="p-1">
      <div className="mb-6">
        <a href="/adminframe/films" className="text-[11px] uppercase tracking-[0.18em] text-white/40 hover:text-white">
          ← Back to films
        </a>
      </div>
      <FilmForm film={film} />
    </div>
  );
}