import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { fail, fromZodError, readJson } from "@/lib/api";
import { updateSettingsSchema } from "@/lib/validation";
import { db } from "@/lib/db";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ settings: await db.settings.findUnique({ where: { id: "singleton" } }) });
}

export async function PUT(req: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const body = await readJson(req);
  if (!body) return fail("Invalid JSON body", 400);

  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) return fromZodError(parsed.error);

  const data = parsed.data;

  const settings = await db.settings.upsert({
    where: { id: "singleton" },
    update: {
      tagline: data.tagline,
      contactEmail: data.contactEmail ?? null,
      socialLinks: data.socialLinks ?? undefined,
    },
    create: {
      id: "singleton",
      tagline: data.tagline,
      contactEmail: data.contactEmail ?? null,
      socialLinks: data.socialLinks ?? {},
    },
  });

  revalidateTag("settings", "max");
  return NextResponse.json({
    settings: {
      tagline: settings.tagline,
      contactEmail: settings.contactEmail,
      socialLinks: settings.socialLinks,
    },
  });
}