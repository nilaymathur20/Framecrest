import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAdminSession } from "@/lib/auth";

/**
 * Guard for admin pages. Redirects to the login page when there is no valid
 * session. Used in server components.
 *
 * Calls `connection()` first so the route is rendered at request time rather
 * than being statically prerendered or streamed as a partial-prerender shell
 * (required under cacheComponents).
 */
export async function requireAdminPage() {
  await connection();
  const session = await getAdminSession();
  if (!session) redirect("/adminframe/login");
  return session;
}