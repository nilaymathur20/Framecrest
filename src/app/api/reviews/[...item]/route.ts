import { reviewItem, reviewEndpoint } from "@/lib/review-api";

type Context = { params: Promise<{ item: string[] }> };
async function handler(request: Request, context: Context) {
  const p = await context.params;
  return reviewEndpoint(() => reviewItem(request, "review", p.item), request);
}

export { handler as GET, handler as POST, handler as PATCH, handler as DELETE };
