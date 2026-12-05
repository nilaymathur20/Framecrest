import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { hiringSettings } from "./hiring-config";
import { deleteHiringFile } from "./hiring-storage";

export async function removeApplications(where: Prisma.ApplicationWhereInput) {
  return db.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(71434912)`;
    const rows = await transaction.application.findMany({ where, take: 200,
      select: { id: true, attachments: { select: { key: true } } } });
    for (const { attachments } of rows) for (const { key } of attachments) {
      await transaction.$executeRaw`INSERT INTO "HiringFileDeletion" ("key") VALUES (${key}) ON CONFLICT DO NOTHING`;
    }
    const removed = await transaction.application.deleteMany({ where: { AND: [where, { id: { in: rows.map(({ id }) => id) } }] } });
    return removed.count;
  });
}

export async function flushHiringFileDeletions() {
  const pending = await db.$queryRaw<{ key: string }[]>`SELECT key FROM "HiringFileDeletion" ORDER BY "createdAt" LIMIT 100`;
  const result = await Promise.allSettled(pending.map(async ({ key }) => {
    await deleteHiringFile(key);
    await db.$executeRaw`DELETE FROM "HiringFileDeletion" WHERE key = ${key}`;
  }));
  return result.filter((entry) => entry.status === "fulfilled").length;
}

export async function cleanHiringData() {
  const { retentionMonths } = await hiringSettings();
  const [{ cutoff }] = await db.$queryRaw<{ cutoff: Date }[]>`SELECT now() - ${retentionMonths} * interval '1 month' AS cutoff`;
  const applications = await removeApplications({ status: { in: ["ARCHIVED", "REJECTED"] }, statusAt: { lt: cutoff } });
  const stale = await db.hiringUpload.findMany({ where: { createdAt: { lt: new Date(Date.now() - 86400000) } }, take: 100 });
  const uploads = await Promise.allSettled(stale.map(async ({ id, key }) => {
    await deleteHiringFile(key);
    await db.hiringUpload.deleteMany({ where: { id } });
  }));
  return { applications, uploads: uploads.filter((result) => result.status === "fulfilled").length, files: await flushHiringFileDeletions() };
}
