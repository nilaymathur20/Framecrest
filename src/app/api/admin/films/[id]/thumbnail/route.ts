import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/require-admin";
import { NextResponse } from "next/server";

// Serves a film thumbnail to admin UI (authenticated). Falls back to a
// neutral placeholder so the table never shows a broken image.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const film = await db.film.findUnique({
    where: { id },
    select: { thumbnail1: true, thumbnail2: true, title: true },
  });

  if (!film) return new NextResponse("Not found", { status: 404 });

  // In this self-contained build there is no object storage wired up, so we
  // return a generated placeholder image describing the film. When a real
  // S3/R2/Cloudinary integration is added, return the stored URL's bytes here.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200">
    <rect width="320" height="200" fill="#171717"/>
    <text x="160" y="92" fill="#555" font-family="sans-serif" font-size="12" text-anchor="middle">${escapeXml(film.title.slice(0, 40))}</text>
    <text x="160" y="112" fill="#333" font-family="sans-serif" font-size="10" text-anchor="middle">No thumbnail uploaded</text>
  </svg>`;

  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "private, max-age=60",
    },
  });
}

function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) =>
    ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c] as string)
  );
}