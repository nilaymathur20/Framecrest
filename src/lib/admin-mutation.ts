import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { fail, ok } from "./api";

type Result = { body: Prisma.InputJsonObject; status: number };

export async function mutateAsAdmin(
  request: Request,
  actor: string,
  operation: string,
  body: unknown,
  write: (transaction: Prisma.TransactionClient) => Promise<Result>,
) {
  const key = request.headers.get("Idempotency-Key");
  if (key && !/^[A-Za-z0-9_-]{8,128}$/.test(key)) return fail("Invalid idempotency key.");
  const fingerprint = createHash("sha256").update(JSON.stringify(body ?? null)).digest("hex");
  const id = key ? JSON.stringify([actor, operation, key]) : null;

  const result = await db.$transaction(async (transaction) => {
    // Keep film catalogue writes ordered across instances and across retries.
    await transaction.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(71434802)`;
    const cutoff = new Date(Date.now() - 86400000);
    if (id) {
      const record = await transaction.adminMutation.findUnique({ where: { id } });
      if (record && record.createdAt >= cutoff) {
        if (record.fingerprint !== fingerprint) return { body: { error: "Idempotency key was used for a different request." }, status: 409 };
        return record.result as unknown as Result;
      }
      if (record) await transaction.adminMutation.delete({ where: { id } });
    }

    const result = await write(transaction);
    if (id && result.status < 400) {
      await transaction.adminMutation.deleteMany({ where: { createdAt: { lt: cutoff } } });
      await transaction.adminMutation.create({ data: { id, fingerprint, result } });
    }
    return result;
  });

  return ok(result.body, result.status);
}
