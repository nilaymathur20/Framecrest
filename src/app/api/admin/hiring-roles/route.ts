import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/require-admin";
import { fail, fromZodError } from "@/lib/api";
import { hiringRoles } from "@/lib/hiring-config";
import { hiringJson } from "@/lib/hiring-protection";
import { applicationTypes, fieldGroups } from "@/lib/hiring-shared";

const item = z.object({ name: z.string().trim().min(1).max(120), fields: z.enum(fieldGroups).nullable(), active: z.boolean() });
const list = z.array(item).min(1, "Keep at least one role per application path").max(60).refine(
  (roles) => new Set(roles.map(({ name }) => name.toLowerCase())).size === roles.length, "Role names must be unique",
);
const input = z.object({ CREW: list, TEAM: list });

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ roles: await hiringRoles() }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const parsed = input.safeParse(await hiringJson(request));
  if (!parsed.success) return fromZodError(parsed.error);
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(71434913)`;
    await tx.hiringRole.deleteMany();
    await tx.hiringRole.createMany({ data: applicationTypes.flatMap((type) => parsed.data[type].map((role, sortOrder) => ({
      type, name: role.name, fields: type === "TEAM" ? role.fields : null, active: role.active, sortOrder,
    }))) });
  });
  return NextResponse.json({ roles: await hiringRoles() });
}


const change = z.object({ type: z.enum(applicationTypes), role: item });

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const parsed = change.safeParse(await hiringJson(request));
  if (!parsed.success) return fromZodError(parsed.error);
  const { type, role } = parsed.data;
  const updated = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(71434913)`;
    const roles = await hiringRoles(tx);
    if (roles[type].length >= 60 || roles[type].some(({ name }) => name.toLowerCase() === role.name.toLowerCase())) return false;
    await tx.hiringRole.deleteMany({ where: { type } });
    await tx.hiringRole.createMany({ data: [...roles[type], role].map((entry, sortOrder) => ({ ...entry, type, sortOrder,
      fields: type === "TEAM" ? entry.fields : null })) });
    return true;
  });
  return updated ? NextResponse.json({ roles: await hiringRoles() }, { status: 201 }) : fail("That role already exists or the list is full", 409);
}

export async function DELETE(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const input = z.object({ type: z.enum(applicationTypes), name: z.string().trim().min(1).max(120) }).safeParse(await hiringJson(request));
  if (!input.success) return fromZodError(input.error);
  const { type, name } = input.data;
  const result = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(71434913)`;
    const roles = await hiringRoles(tx);
    const updated = roles[type].filter((role) => role.name !== name);
    if (updated.length === roles[type].length) return 404;
    if (!updated.length) return 409;
    await tx.hiringRole.deleteMany({ where: { type } });
    await tx.hiringRole.createMany({ data: updated.map((entry, sortOrder) => ({ ...entry, type, sortOrder })) });
    return 200;
  });
  if (result === 404) return fail("Role not found", 404);
  if (result === 409) return fail("Keep at least one role per application path", 409);
  return NextResponse.json({ roles: await hiringRoles() });
}
