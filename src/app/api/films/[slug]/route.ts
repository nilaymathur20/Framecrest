import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { fail } from "@/lib/api";
import { slugParamsSchema, serializeFilm } from "@/lib/validation";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const parsedParams = slugParamsSchema.safeParse(await params);
  if (!parsedParams.success) return fail("Invalid film slug", 400);
  const { slug } = parsedParams.data;

  const film = await db.film.findUnique({ where: { slug } });
  // Only published films are publicly readable, including by slug.
  if (!film || !film.published) return fail("Film not found", 404);

  return NextResponse.json({ film: serializeFilm(film) });
}