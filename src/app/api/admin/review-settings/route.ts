import { adminReviewRequest } from "@/lib/admin-reviews";
import { reviewEndpoint } from "@/lib/review-api";

function handler(request: Request) {
  const parts: string[] = [];
  return reviewEndpoint(() => adminReviewRequest(request, "review-settings", parts), request);
}

export { handler as GET, handler as PUT };
