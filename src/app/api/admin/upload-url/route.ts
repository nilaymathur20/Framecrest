import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/require-admin";
import { fail, fromZodError, readJson } from "@/lib/api";
import { localImageUpload } from "@/lib/local-images";
import { signImageUpload } from "@/lib/storage";

const upload = z.object({
  contentType: z.literal("image/webp"),
  size: z.number().int().positive().max(8 * 1024 * 1024),
  folder: z.enum(["films", "about"]).default("films"),
});

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const payload = upload.safeParse(await readJson(request));
  if (!payload.success) return fromZodError(payload.error);
  try {
    const { folder, size } = payload.data;
    const result = await signImageUpload(folder, size) ?? localImageUpload(new URL(request.url).origin, folder, size);
    return result ? NextResponse.json(result) : fail("Image storage is not configured. You can paste an image URL.", 503);
  } catch {
    return fail("Could not start the upload. Try again.", 502);
  }
}
