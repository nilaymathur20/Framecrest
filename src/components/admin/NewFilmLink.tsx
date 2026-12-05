"use client";

import { useRouter } from "next/navigation";

export function NewFilmLink() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.push("/adminframe/films/new")}
      className="rounded-none bg-white px-4 py-2 text-[11px] uppercase tracking-[0.2em] text-black transition-colors hover:bg-white/85"
    >
      + Create
    </button>
  );
}