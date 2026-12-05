import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/require-admin";
import { fromZodError } from "@/lib/api";
import { applicationOrder, applicationWhere, listApplicationSelect, pageSize, parseApplicationFilters } from "@/lib/application-review";

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const parsed = parseApplicationFilters(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return fromZodError(parsed.error);
  const where = applicationWhere(parsed.data);
  const [applications, total] = await Promise.all([
    db.application.findMany({ where, orderBy: applicationOrder(parsed.data.sort), select: listApplicationSelect,
      skip: (parsed.data.page - 1) * pageSize, take: pageSize }),
    db.application.count({ where }),
  ]);
  return NextResponse.json({ applications, total, page: parsed.data.page }, { headers: { "Cache-Control": "private, no-store" } });
}
