import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { filmQuerySchema, serializeFilm } from "@/lib/validation";
import { fail } from "@/lib/api";

// Public read-only film listing with optional filters.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const parsed = filmQuerySchema.safeParse({
    status: url.searchParams.get("status") ?? undefined,
    type: url.searchParams.get("type") ?? undefined,
    genre: url.searchParams.get("genre") ?? undefined,
    year: url.searchParams.get("year") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid filters" },
      { status: 422 }
    );
  }

  const { status, type, genre, year } = parsed.data;

  const films = await db.film.findMany({
    where: {
      published: true,
      ...(status ? { status } : {}),
      ...(type ? { type } : {}),
      ...(year ? { releaseYear: year } : {}),
      ...(genre ? { genres: { has: genre } } : {}),
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ films: films.map(serializeFilm) });
}