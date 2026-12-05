import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/require-admin";
import { fromZodError, readJson } from "@/lib/api";
import { mutateAsAdmin } from "@/lib/admin-mutation";
import { cleanUnusedImages, publicFilmChanged } from "@/lib/film-mutations";
import { createFilmSchema } from "@/lib/validation";

const schema = z.object({ action: z.enum(["publish", "unpublish", "delete"]), ids: z.array(z.string().min(1)).min(1).max(250) });

export async function PATCH(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const parsed = schema.safeParse(await readJson(request));
  if (!parsed.success) return fromZodError(parsed.error);
  const { action, ids } = parsed.data;
  const where = { id: { in: ids } };
  let images: (string | null)[] = [];

  const response = await mutateAsAdmin(request, auth.email, "film:bulk", parsed.data, async (transaction) => {
    if (action === "publish") {
      const films = await transaction.film.findMany({ where });
      const invalid = films.find((film) => !createFilmSchema.safeParse({ ...film, published: true }).success);
      if (invalid) return { body: { error: `Complete the required fields for “${invalid.title}” before publishing.` }, status: 422 };
    }
    if (action === "delete") {
      const films = await transaction.film.findMany({ where, select: { thumbnail1: true, thumbnail2: true } });
      const result = await transaction.film.deleteMany({ where });
      images = films.flatMap((film) => [film.thumbnail1, film.thumbnail2]);
      return { body: { ok: true, count: result.count }, status: 200 };
    }
    const result = await transaction.film.updateMany({
      where, data: { published: action === "publish", ...(action === "unpublish" ? { featured: false } : {}) },
    });
    return { body: { ok: true, count: result.count }, status: 200 };
  });
  if (response.ok) {
    publicFilmChanged(action === "publish" ? "refresh" : "expire");
    await cleanUnusedImages(images);
  }
  return response;
}
