import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/require-admin";
import { fromZodError, readJson } from "@/lib/api";
import { mutateAsAdmin } from "@/lib/admin-mutation";
import { publicFilmChanged } from "@/lib/film-mutations";

const schema = z.object({ ids: z.array(z.string().min(1)).min(1).max(10000).refine((ids) => ids.length === new Set(ids).size) });

export async function PATCH(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const parsed = schema.safeParse(await readJson(request));
  if (!parsed.success) return fromZodError(parsed.error);
  const { ids } = parsed.data;
  const response = await mutateAsAdmin(request, auth.email, "film:reorder", parsed.data, async (transaction) => {
    const current = await transaction.film.findMany({ select: { id: true } });
    const known = new Set(current.map((film) => film.id));
    if (known.size !== ids.length || ids.some((id) => !known.has(id))) {
      return { body: { error: "The film list changed. Refresh it before reordering." }, status: 409 };
    }
    await transaction.$executeRaw`
      UPDATE "Film" AS film SET "sortOrder" = sorted.position - 1
      FROM unnest(${ids}::text[]) WITH ORDINALITY AS sorted(id, position)
      WHERE film.id = sorted.id
    `;
    return { body: { ok: true, count: ids.length }, status: 200 };
  });
  if (response.ok) publicFilmChanged();
  return response;
}
