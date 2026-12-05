import { adminReviewRequest } from "@/lib/admin-reviews";
import { reviewEndpoint } from "@/lib/review-api";

async function handler(request: Request, { params }: { params: Promise<{ parts?: string[] }> }) {
  const { parts = [] } = await params;
  return reviewEndpoint(() => adminReviewRequest(request, "reviews", parts), request);
}

export { handler as GET, handler as POST, handler as PATCH, handler as DELETE };
