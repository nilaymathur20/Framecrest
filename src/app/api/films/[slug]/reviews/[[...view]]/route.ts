import { filmReviews, reviewEndpoint } from "@/lib/review-api";

type Context = { params: Promise<{ slug: string; view?: string[] }> };
async function handler(request: Request, context: Context) {
  const p = await context.params;
  return reviewEndpoint(() => filmReviews(request, p.slug, p.view ?? []), request);
}

export { handler as GET, handler as POST };
