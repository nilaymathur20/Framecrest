import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/auth";
import { rollupAnalytics } from "@/lib/analytics-report";

export const maxDuration = 45;

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32 || !safeEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return new Response(null, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json(await rollupAnalytics(), { headers: { "Cache-Control": "no-store" } });
}

// Schedulers such as Vercel Cron invoke GET with the same Bearer token.
export const GET = POST;
