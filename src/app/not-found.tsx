import Link from "next/link";
import { FramecrestMark } from "@/components/FramecrestMark";

export default function NotFound() {
  return <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-start justify-center gap-5 px-5 py-16 sm:px-8">
    <FramecrestMark />
    <p className="review-stamp">404</p>
    <h1 className="giant text-5xl sm:text-7xl">Page not found</h1>
    <p>The page may have moved. You can find the studio’s films and contact details from home.</p>
    <Link className="review-control review-primary inline-flex items-center" href="/">Back to Framecrest</Link>
  </main>;
}
