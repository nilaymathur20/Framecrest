import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { fail, fromZodError, readJson } from "@/lib/api";
import { updateAboutSchema } from "@/lib/validation";
import { cleanUnusedImages } from "@/lib/film-mutations";
import { db } from "@/lib/db";

// Singleton upsert: keeps id "singleton", creating it on first run if missing.
export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ about: await db.about.findUnique({ where: { id: "singleton" } }) });
}

export async function PUT(req: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const body = await readJson(req);
  if (!body) return fail("Invalid JSON body", 400);

  const parsed = updateAboutSchema.safeParse(body);
  if (!parsed.success) return fromZodError(parsed.error);

  const { heading, founderName, role, body: text, quote, photoUrl } = parsed.data;

  const previous = await db.about.findUnique({ where: { id: "singleton" }, select: { photoUrl: true } });
  const about = await db.about.upsert({
    where: { id: "singleton" },
    update: {
      heading,
      founderName,
      role,
      body: text,
      quote,
      photoUrl: photoUrl ?? null,
    },
    create: {
      id: "singleton",
      heading,
      founderName,
      role,
      body: text,
      quote,
      photoUrl: photoUrl ?? null,
    },
  });

  revalidateTag("about", previous?.photoUrl && previous.photoUrl !== about.photoUrl ? { expire: 0 } : "max");
  if (previous?.photoUrl !== about.photoUrl) await cleanUnusedImages([previous?.photoUrl]);
  return NextResponse.json({ about });
}