import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { fail } from "@/lib/api";
import { db } from "@/lib/db";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  if (!id) return fail("Invalid message id", 400);

  const body = await req.json().catch(() => null);
  const read = (body as { read?: unknown } | null)?.read;

  if (typeof read !== "boolean") return fail("`read` must be a boolean", 422);

  const message = await db.message.update({ where: { id }, data: { read } });
  return NextResponse.json({ message });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  if (!id) return fail("Invalid message id", 400);

  await db.message.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}