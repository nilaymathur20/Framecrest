import { requireAdmin } from "@/lib/require-admin";
import { localImagesEnabled, putLocalImage, readLocalImage } from "@/lib/local-images";

type Context = { params: Promise<{ folder: string; name: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { folder, name } = await params;
  const bytes = await readLocalImage(folder, name);
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(bytes, {
    headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=86400, immutable", "X-Content-Type-Options": "nosniff" },
  });
}

export async function PUT(request: Request, { params }: Context) {
  if (!localImagesEnabled()) return new Response(null, { status: 404 });
  const auth = await requireAdmin();
  if (auth instanceof Response) return auth;
  if (request.headers.get("origin") !== new URL(request.url).origin) return new Response(null, { status: 403 });
  const { folder, name } = await params;
  return new Response(null, { status: await putLocalImage(request, folder, name) });
}
