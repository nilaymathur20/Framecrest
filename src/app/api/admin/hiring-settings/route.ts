import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/require-admin";
import { db } from "@/lib/db";
import { hiringSettings } from "@/lib/hiring-config";
import { hiringJson } from "@/lib/hiring-protection";
import { fromZodError } from "@/lib/api";
import { hiringEmailAvailable } from "@/lib/hiring-email";

const input = z.object({
  crewOpen: z.boolean(), teamOpen: z.boolean(), closedMessage: z.string().trim().min(1).max(500),
  reviewers: z.array(z.string().trim().min(1).max(100)).max(50),
  notifyEmails: z.array(z.string().trim().email().max(200)).max(10),
  confirmEmailEnabled: z.boolean(), confirmationText: z.string().trim().min(1).max(1000),
  retentionMonths: z.number().int().min(1).max(36),
});

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ settings: await hiringSettings(), emailAvailable: hiringEmailAvailable() }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const parsed = input.safeParse(await hiringJson(request));
  if (!parsed.success) return fromZodError(parsed.error);
  const data = { ...parsed.data, reviewers: [...new Set(parsed.data.reviewers)], notifyEmails: [...new Set(parsed.data.notifyEmails)] };
  const settings = await db.hiringSettings.upsert({ where: { id: "singleton" }, create: { id: "singleton", ...data }, update: data });
  return NextResponse.json({ settings });
}
