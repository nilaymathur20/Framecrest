import { db } from "@/lib/db";
import { hiringOrigin } from "@/lib/hiring-protection";
import { verifyLocalFile, writeLocalHiringFile } from "@/lib/hiring-storage";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const query = new URL(request.url).searchParams;
  if (!hiringOrigin(request) || !verifyLocalFile(`put:${id}`, query.get("token"), query.get("expires"))) return new Response(null, { status: 403 });
  const file = await db.hiringUpload.findUnique({ where: { id } });
  if (!file || Number(request.headers.get("content-length")) !== file.size || request.headers.get("content-type") !== file.mime) {
    return new Response(null, { status: 400 });
  }
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length !== file.size) return new Response(null, { status: 400 });
  try { await writeLocalHiringFile(file.key, bytes); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return new Response(null, { status: 409 });
    throw error;
  }
  return new Response(null, { status: 201 });
}
