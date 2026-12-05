import type { Metadata, Viewport } from "next";
import { AdminShell } from "@/components/admin/AdminShell";

export const metadata: Metadata = {
  title: "Admin — Framecrest Studios",
  robots: { index: false, follow: false, nocache: true },
};

export const viewport: Viewport = {
  themeColor: "#000000",
};

/**
 * Protected admin layout (route group `(admin)`).
 *
 * Applies the shared control-room shell to every authenticated page. The
 * sign-in page deliberately lives outside this group so it renders bare.
 *
 * This shell is presentational and does NOT read cookies/session, so it stays
 * renderable. Auth is enforced per page via `requireAdminPage()`, and every
 * /api/admin/* route re-verifies the JWT server-side.
 */
export default function AdminGroupLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}