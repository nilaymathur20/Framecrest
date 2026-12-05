import { revalidateTag } from "next/cache";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { cleanImage } from "./storage";
import { serializeFilm } from "./validation";

export function publicFilmChanged(freshness: "refresh" | "expire" = "refresh") {
  revalidateTag("films", freshness === "expire" ? { expire: 0 } : "max");
}

export function filmResult(film: Parameters<typeof serializeFilm>[0], status = 200) {
  return { body: { film: JSON.parse(JSON.stringify(serializeFilm(film))) as Prisma.InputJsonObject }, status };
}

export async function uniqueFilmSlug(transaction: Prisma.TransactionClient, title: string) {
  const base = title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 160) || "film";
  let candidate = base;
  for (let index = 2; await transaction.film.findUnique({ where: { slug: candidate }, select: { id: true } }); index++) {
    candidate = `${base}-${index}`;
  }
  return candidate;
}

export async function cleanUnusedImages(images: (string | null | undefined)[]) {
  await Promise.allSettled(images.map((image) => cleanImage(image, async (url) => {
    const aliases = { startsWith: url + "#" };
    const [film, about] = await Promise.all([
      db.film.findFirst({ where: { OR: [{ thumbnail1: url }, { thumbnail2: url }, { thumbnail1: aliases }, { thumbnail2: aliases }] }, select: { id: true } }),
      db.about.findFirst({ where: { OR: [{ photoUrl: url }, { photoUrl: aliases }] }, select: { id: true } }),
    ]);
    return Boolean(film || about);
  }))).then((results) => {
    for (const result of results) if (result.status === "rejected") console.error("Managed image cleanup failed", result.reason);
  });
}
