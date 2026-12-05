import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, verifySessionToken } from "@/lib/auth";

/**
 * Proxy (Next 16 renamed Middleware): guards the admin panel and its API.
 *
 * - /adminframe/* (except the login page) -> redirect to /adminframe/login
 * - /api/admin/* (except the login route) -> 401 JSON
 *
 * Every API handler ALSO re-verifies the session server-side
 * (requireAdmin), so the proxy is a fast first gate, not the only one.
 * This file runs on the Node runtime, so it can reuse the auth helpers.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  const tlsHeader = process.env.HTTPS_PROXY_HEADER;
  if (process.env.NODE_ENV === "production" && site?.startsWith("https://") && process.env.ENFORCE_HTTPS !== "0") {
    const protocol = tlsHeader ? request.headers.get(tlsHeader)?.trim().toLowerCase() : request.nextUrl.protocol.slice(0, -1);
    if (protocol !== "https") {
      const secure = new URL(site);
      secure.pathname = pathname;
      secure.search = search;
      return NextResponse.redirect(secure, 308);
    }
  }
  if (pathname !== "/films" && !pathname.startsWith("/adminframe") && !pathname.startsWith("/api/admin/")) {
    return NextResponse.next();
  }
  if (pathname === "/films") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.hash = pathname.slice(1);
    return NextResponse.redirect(url);
  }
  if (pathname.startsWith("/api/admin/") && ["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    const origin = request.headers.get("origin");
    const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL;
    if (!origin || (origin !== request.nextUrl.origin && origin !== configuredOrigin?.replace(/\/$/, ""))) {
      return NextResponse.json({ error: "Request origin is not allowed" }, { status: 403 });
    }
  }
  const token = request.cookies.get(ADMIN_COOKIE)?.value;
  const session = token ? verifySessionToken(token) : null;

  const isLoginPage = pathname === "/adminframe/login";
  const isLoginApi = pathname === "/api/admin/login";

  if (pathname.startsWith("/api/admin/") && !isLoginApi) {
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/adminframe") && !isLoginPage) {
    if (!session) {
      const url = new URL("/adminframe/login", request.url);
      url.searchParams.set("next", pathname + search);
      if (token) url.searchParams.set("error", "expired");
      return NextResponse.redirect(url);
    }
  }

  const legacyAnalytics = /^\/adminframe\/analytics\/films(?:\/([^/]+))?$/.exec(pathname);
  if (legacyAnalytics) {
    const url = request.nextUrl.clone();
    url.pathname = "/adminframe/analytics";
    if (legacyAnalytics[1]) url.searchParams.set("film", legacyAnalytics[1]);
    url.hash = legacyAnalytics[1] ? "film-detail" : "film-performance";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};