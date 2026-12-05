import { NextResponse } from "next/server";
import { publicHiring } from "@/lib/hiring-config";

export async function GET() {
  return NextResponse.json(await publicHiring(), { headers: { "Cache-Control": "no-store" } });
}
