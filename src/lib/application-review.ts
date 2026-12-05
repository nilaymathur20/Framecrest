import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import { hiringSettings } from "./hiring-config";
import { applicationStatuses, applicationTypes, travel, type HiringType } from "./hiring-shared";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const time = new Date(value);
  return Number.isFinite(time.getTime()) && time.toISOString().slice(0, 10) === value;
});
export const applicationFilters = z.object({
  type: z.enum(applicationTypes).optional(), status: z.enum(applicationStatuses).optional(),
  q: z.string().trim().max(120).optional(), city: z.string().trim().max(140).optional(), role: z.string().trim().max(120).optional(),
  experience: z.string().trim().max(40).optional(), travel: z.enum(travel).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(), assignedTo: z.string().trim().max(120).optional(),
  from: date.optional(), to: date.optional(), sort: z.enum(["newest", "oldest", "rating", "name"]).default("newest"),
  page: z.coerce.number().int().min(1).max(10000).default(1),
}).refine(({ from, to }) => !from || !to || from <= to, "Choose a valid date range");

export const reviewUpdate = z.object({
  status: z.enum(applicationStatuses).optional(), rating: z.number().int().min(1).max(5).nullable().optional(),
  assignedTo: z.string().trim().min(1).max(120).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(36)).max(12).optional(),
  tag: z.string().trim().min(1).max(36).optional(),
  reviewer: z.string().trim().min(1).max(120).optional(),
}).refine(({ status, rating, assignedTo, tags, tag }) => status !== undefined || rating !== undefined ||
  assignedTo !== undefined || tags !== undefined || tag !== undefined, "Choose a review change");

export type ReviewsFilter = z.infer<typeof applicationFilters>;
export type ReviewChange = z.infer<typeof reviewUpdate>;
export const pageSize = 30;

export function parseApplicationFilters(entries: Record<string, unknown>) {
  return applicationFilters.safeParse(Object.fromEntries(Object.entries(entries).filter(([, value]) => value !== "")));
}

export function applicationWhere(filters: ReviewsFilter): Prisma.ApplicationWhereInput {
  const { type, status, role, city, q, experience, assignedTo, travel, rating, from, to } = filters;
  const end = to ? new Date(new Date(to).getTime() + 86400000) : undefined;
  return {
    type, status, experience,
    assignedTo: assignedTo === "unassigned" ? null : assignedTo,
    rating,
    primaryRole: role ? { equals: role, mode: "insensitive" } : undefined,
    city: city ? { contains: city, mode: "insensitive" } : undefined,
    details: travel ? { path: ["travel"], equals: travel } : undefined,
    createdAt: from || end ? { gte: from ? new Date(from) : undefined, lt: end } : undefined,
    OR: q ? ["name", "primaryRole", "city", "ref"].map((key) => ({ [key]: { contains: q, mode: "insensitive" } })) : undefined,
  };
}

export function applicationOrder(sort: ReviewsFilter["sort"]): Prisma.ApplicationOrderByWithRelationInput[] {
  if (sort === "name") return [{ name: "asc" }, { id: "asc" }];
  if (sort === "rating") return [{ rating: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }, { id: "asc" }];
  return [{ createdAt: sort === "oldest" ? "asc" : "desc" }, { id: "asc" }];
}

export const listApplicationSelect = {
  id: true, name: true, ref: true, type: true, status: true, read: true, city: true, primaryRole: true,
  experience: true, rating: true, assignedTo: true, tags: true, createdAt: true,
} satisfies Prisma.ApplicationSelect;

export async function applicationStats() {
  const groups = await db.application.groupBy({ by: ["type", "status"], _count: { _all: true } });
  const totals = { CREW: 0, TEAM: 0 };
  const fresh = { CREW: 0, TEAM: 0 };
  for (const item of groups) {
    totals[item.type] += item._count._all;
    if (item.status === "NEW") fresh[item.type] += item._count._all;
  }
  return { totals, fresh, newCount: fresh.CREW + fresh.TEAM, groups: groups.map((item) => ({
    type: item.type as HiringType, status: item.status, count: item._count._all,
  })) };
}

export async function reviewActor(email: string, reviewer?: string, assignee?: string | null) {
  const { reviewers } = await hiringSettings();
  if (reviewer && !reviewers.includes(reviewer)) return null;
  if (assignee && !reviewers.includes(assignee)) return null;
  // This account is shared. Reviewer labels reflect the staffer's selected name.
  return reviewer || email;
}

export async function changeApplications(ids: string[], change: ReviewChange, actor: string) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(71434912)`;
    const rows = await tx.application.findMany({ where: { id: { in: ids } } });
    for (const row of rows) {
      const data: Prisma.ApplicationUpdateInput = {};
      const events: { actor: string; action: string; from: string | null; to: string | null }[] = [];
      function log(action: string, from: string | number | null, to: string | number | null) {
        events.push({ actor, action, from: from === null ? null : String(from), to: to === null ? null : String(to) });
      }
      if (change.status && change.status !== row.status) {
        data.status = change.status; data.statusAt = new Date(); data.read = change.status !== "NEW";
        log("status_changed", row.status, change.status);
      }
      if (change.rating !== undefined && change.rating !== row.rating) { data.rating = change.rating; log("rated", row.rating, change.rating); }
      if (change.assignedTo !== undefined && change.assignedTo !== row.assignedTo) { data.assignedTo = change.assignedTo; log("assigned", row.assignedTo, change.assignedTo); }
      const proposed = change.tags ?? (change.tag ? [...row.tags, change.tag] : row.tags);
      const tags = [...new Set(proposed)].slice(0, 12);
      if (tags.join("\0") !== row.tags.join("\0")) { data.tags = tags; log("tagged", row.tags.join(", "), tags.join(", ")); }
      if (events.length) await tx.application.update({ where: { id: row.id }, data: { ...data, events: { create: events } } });
    }
    return rows.length;
  });
}

export async function readApplication(id: string) {
  await db.application.updateMany({ where: { id, read: false }, data: { read: true } });
  return db.application.findUnique({ where: { id }, include: {
    attachments: { select: { id: true, kind: true, filename: true, mime: true, size: true } },
    notes: { orderBy: { createdAt: "desc" } },
    events: { orderBy: { createdAt: "desc" } },
  } });
}
