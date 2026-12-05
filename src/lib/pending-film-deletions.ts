import { db } from "./db";
import { cleanUnusedImages } from "./film-mutations";

export async function finishFilmDeletions() {
  const result = await db.$transaction(async (transaction) => {
    const due = await transaction.$queryRaw<{ ids: string[] }[]>`
      DELETE FROM "PendingFilmDeletion" WHERE "executeAt" <= now() RETURNING ids
    `;
    const ids = [...new Set(due.flatMap((job) => job.ids))];
    if (!ids.length) return null;
    const films = await transaction.film.findMany({
      where: { id: { in: ids } }, select: { thumbnail1: true, thumbnail2: true },
    });
    await transaction.film.deleteMany({ where: { id: { in: ids } } });
    return films.flatMap((film) => [film.thumbnail1, film.thumbnail2]);
  });
  if (result) await cleanUnusedImages(result);
  return result !== null;
}
