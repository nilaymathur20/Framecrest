import { FilmForm } from "@/components/admin/FilmForm";

export const metadata = { title: "Add film — Admin" };

export const instant = false;

export default function AddFilmPage() {
  return (
    <div className="p-1">
      <div className="mb-6">
        <a href="/adminframe/films" className="text-[11px] uppercase tracking-[0.18em] text-white/40 hover:text-white">
          ← Back to films
        </a>
      </div>
      <FilmForm />
    </div>
  );
}