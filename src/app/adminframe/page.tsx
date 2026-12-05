import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth";

export const metadata = { title: "Admin", robots: { index: false, follow: false } };

export const instant = false;

export default async function AdminIndexPage() {
  const session = await getAdminSession();
  if (session) redirect("/adminframe/dashboard");
  redirect("/adminframe/login");
}