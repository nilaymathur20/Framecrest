import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/auth";
import { cleanHiringData } from "@/lib/hiring-cleanup";

export const maxDuration = 45;

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32 || !safeEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return new Response(null, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json(await cleanHiringData(), { headers: { "Cache-Control": "no-store" } });
}

export const GET = POST;
