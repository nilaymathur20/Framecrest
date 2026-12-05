import { after, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/require-admin";
import { fail, fromZodError, readJson } from "@/lib/api";
import { mutateAsAdmin } from "@/lib/admin-mutation";
import { publicFilmChanged } from "@/lib/film-mutations";
import { finishFilmDeletions } from "@/lib/pending-film-deletions";

export const maxDuration = 30;

const schema = z.object({ id: z.uuid(), ids: z.array(z.string().min(1)).min(1).max(250) });

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const parsed = schema.safeParse(await readJson(request));
  if (!parsed.success) return fromZodError(parsed.error);
  const { id, ids } = parsed.data;
  const response = await mutateAsAdmin(request, auth.email, `film:stage-deletion:${id}`, { ids }, async (transaction) => {
    const overlapping = await transaction.$queryRaw<{ id: string }[]>`
      SELECT id FROM "PendingFilmDeletion" WHERE ids && ${ids}::text[] LIMIT 1
    `;
    if (overlapping.length) return { body: { error: "A deletion is already scheduled for one of these films." }, status: 409 };
    const [pending] = await transaction.$queryRaw<{ executeAt: Date }[]>`
      INSERT INTO "PendingFilmDeletion" (id, ids, "executeAt")
      VALUES (${id}, ${ids}::text[], now() + interval '15 seconds')
      ON CONFLICT (id) DO NOTHING RETURNING "executeAt"
    `;
    if (!pending) return { body: { error: "This deletion is already scheduled." }, status: 409 };
    return { body: { ok: true, deadline: pending.executeAt.getTime() }, status: 202 };
  });
  if (response.ok) {
    const { deadline } = await response.clone().json() as { deadline: number };
    after(async () => {
      await new Promise((resolve) => setTimeout(resolve, Math.max(50, deadline - Date.now() + 50)));
      if (await finishFilmDeletions()) publicFilmChanged("expire");
    });
  }
  return response;
}

export async function DELETE(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const id = new URL(request.url).searchParams.get("id");
  if (!z.uuid().safeParse(id).success) return fail("Invalid deletion ID");
  return mutateAsAdmin(request, auth.email, `film:undo-deletion:${id}`, null, async (transaction) => {
    const stopped = await transaction.$executeRaw`
      DELETE FROM "PendingFilmDeletion" WHERE id = ${id} AND "executeAt" > now()
    `;
    return stopped
      ? { body: { ok: true }, status: 200 }
      : { body: { error: "The undo window has closed." }, status: 409 };
  });
}
