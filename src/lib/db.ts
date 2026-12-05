import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

// Next dev hot-reloads modules and would otherwise exhaust connections.
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;