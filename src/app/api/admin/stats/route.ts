import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { getDashboardData } from "@/lib/dashboard-data";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const stats = await getDashboardData();
  return NextResponse.json({ stats });
}
