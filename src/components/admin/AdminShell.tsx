"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { ToastProvider } from "./ToastProvider";
import { FramecrestMark } from "../FramecrestMark";
import { AdminDialog } from "./AdminDialog";
import { allowAdminNavigation } from "./unsaved";
import { CommandPalette } from "./CommandPalette";

/**
 * Admin shell — "a quiet control room".
 *
 * - Left rail: Framecrest wordmark (Cinzel), nav with a red marker on the
 *   active item, and View site / Log out at the foot. Collapses to icons on
 *   tablets.
 * - Top bar: Cmd/Ctrl+K command search, one red [+ Create] button, View site,
 *   Log out.
 * - Phones: a bottom tab bar (Dashboard, Films, Messages, More) instead of
 *   the rail.
 * - Toasts (bottom-left) and a command palette (Ctrl/Cmd+K) are global.
 *
 * Presentational: it reads no session; auth is enforced per page/server route.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ShellInner>{children}</ShellInner>
    </ToastProvider>
  );
}

function ShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [reviews, setReviews] = useState(0);
  const [applications, setApplications] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);

  // Global Ctrl/Cmd+K to toggle the palette.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch("/api/admin/session", { signal: controller.signal });
        if (response.ok) { const data = await response.json(); setUnread(data.unread ?? 0); setApplications(data.applications ?? 0); setReviews(data.reviews ?? 0); }
        if (response.status === 401) {
          const query = new URLSearchParams({ error: "expired", next: location.pathname + location.search });
          location.assign(`/adminframe/login?${query}`);
        }
      } catch { /* A temporary connection failure leaves the current count visible. */ }
    }
    void refresh();
    window.addEventListener("admin:unread", refresh);
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 30000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("admin:unread", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [pathname]);

  const isDashboard = pathname === "/adminframe/dashboard";
  const isFilms = pathname === "/adminframe/films" || pathname.startsWith("/adminframe/films/");
  const isAbout = pathname === "/adminframe/about";
  const isMessages = pathname === "/adminframe/messages";

  const nav = [
    { href: "/adminframe/dashboard", label: "Dashboard", key: "dash", active: isDashboard },
    { href: "/adminframe/films", label: "Films", key: "films", active: isFilms },
    { href: "/adminframe/reviews", label: "Reviews", key: "reviews", active: pathname.startsWith("/adminframe/reviews") },
    { href: "/adminframe/analytics", label: "Analytics", key: "analytics", active: pathname.startsWith("/adminframe/analytics") },
    { href: "/adminframe/about", label: "About", key: "about", active: isAbout },
    { href: "/adminframe/applications", label: "Applications", key: "applications", active: pathname.startsWith("/adminframe/applications") },
    { href: "/adminframe/messages", label: "Messages", key: "messages", active: isMessages },
    { href: "/adminframe/settings", label: "Settings", key: "settings", active: pathname === "/adminframe/settings" },
  ];

  return (
    <div className="admin-shell min-h-screen bg-[var(--color-admin-bg)] text-[var(--color-text)]">
      {/* Sidebar (hidden below sm) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-16 flex-col lg:w-56 border-r border-white/10 bg-[var(--color-admin-surface)] sm:flex">
        <div className="flex h-14 items-center gap-2.5 border-b border-white/10 px-4">
          <Link href="/adminframe/dashboard" className="flex items-center gap-2.5">
            <FramecrestMark className="admin-wordmark" />
          </Link>
        </div>

        <nav aria-label="Admin" className="flex-1 space-y-0.5 p-3">
          {nav.map((n) => (
            <Link
              key={n.key}
              href={n.href}
              aria-current={n.active ? "page" : undefined}
              className={`group relative flex items-center gap-3 px-3 py-2 text-sm transition-colors ${
                n.active ? "text-white" : "text-white/60 hover:bg-white/5 hover:text-white"
              }`}
            >
              {n.active && (
                <span
                  aria-hidden
                  className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 bg-[var(--color-red)]"
                />
              )}
              <span
                aria-hidden
                className={`w-4 text-center text-xs ${
                  n.active ? "text-[var(--color-red)]" : "text-white/35 group-hover:text-white/70"
                }`}
              >
                {iconFor(n.key)}
              </span>
              <span className="sr-only lg:not-sr-only">{n.label}</span>
              {n.key === "reviews" && reviews > 0 && <span className="ml-auto text-xs text-red-bright" aria-label={`${reviews} items awaiting moderation`}>{reviews}</span>}
              {n.key === "applications" && applications > 0 && <span className="ml-auto text-xs text-red-bright" aria-label={`${applications} new applications`}>{applications}</span>}
              {n.key === "messages" && unread > 0 && <span className="ml-auto text-xs text-red-bright" aria-label={`${unread} unread`}>{unread}</span>}
            </Link>
          ))}
        </nav>

        <div className="space-y-1 border-t border-white/10 p-3">
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3 px-3 py-2 text-sm text-white/60 transition-colors hover:text-white"
          >
            <span aria-hidden className="w-4 text-center text-xs text-white/35">↗</span>
            <span className="sr-only lg:not-sr-only">View site</span>
          </a>
          <form action="/api/admin/logout" method="post" onSubmit={(event) => { if (!allowAdminNavigation()) event.preventDefault(); }}>
            <button
              type="submit"
              className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-white/60 transition-colors hover:text-white"
            >
              <span aria-hidden className="w-4 text-center text-xs text-white/35">⎋</span>
              <span className="sr-only lg:not-sr-only">Log out</span>
            </button>
          </form>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-h-screen flex-col sm:pl-16 lg:pl-56">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-white/10 bg-[var(--color-admin-bg)]/95 px-4 backdrop-blur">
          <div className="flex-1" />

          {/* Command search trigger */}
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Search (Ctrl+K)"
            className="flex min-h-11 min-w-0 max-w-64 flex-1 items-center gap-2 border border-white/15 bg-[var(--color-admin-surface)] px-3 text-left text-xs text-white/40 transition-colors hover:border-white/30 hover:text-white/60"
          >
            <span aria-hidden>⌕</span>
            <span className="flex-1">Search films, messages…</span>
            <kbd className="hidden border border-white/15 px-1.5 py-0.5 text-[10px] text-white/40 sm:inline">Ctrl/⌘ K</kbd>
          </button>

          <Link
            href="/adminframe/films/new"
            className="inline-flex min-h-11 items-center gap-1.5 bg-[var(--color-red)] px-3.5 text-[11px] font-medium uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#c00500] "
          >
            + Create
          </Link>

          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="hidden text-[11px] uppercase tracking-[0.18em] text-white/50 hover:text-white md:inline"
          >
            View site ↗
          </a>

          <form action="/api/admin/logout" method="post" onSubmit={(event) => { if (!allowAdminNavigation()) event.preventDefault(); }}>
            <button
              type="submit"
              className="text-[11px] uppercase tracking-[0.18em] text-white/50 transition-colors hover:text-white"
            >
              Log out
            </button>
          </form>
        </header>

        <main className="flex-1 p-4 pb-24 sm:p-6 lg:p-8 lg:pb-8">{children}</main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Admin mobile"
        className="admin-tabbar fixed inset-x-0 bottom-0 z-30 flex border-t border-white/10 bg-[var(--color-admin-surface)] sm:hidden"
      >
        {[
          { href: "/adminframe/dashboard", label: "Home", key: "dash", active: isDashboard },
          { href: "/adminframe/films", label: "Films", key: "films", active: isFilms },
          { href: "/adminframe/messages", label: "Messages", key: "messages", active: isMessages },
        ].map((t) => (
          <Link
            key={t.key}
            href={t.href}
            aria-current={t.active ? "page" : undefined}
            className={`flex flex-1 flex-col min-h-11 items-center gap-0.5 py-2.5 text-[10px] uppercase tracking-[0.14em] ${
              t.active ? "text-white" : "text-white/45"
            }`}
          >
            <span aria-hidden className={`text-sm ${t.active ? "text-[var(--color-red)]" : ""}`}>
              {iconFor(t.key)}
            </span>
            {t.label}{t.key === "messages" && unread > 0 ? ` (${unread})` : ""}
          </Link>
        ))}
        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
          aria-label="More"
          className="flex flex-1 flex-col min-h-11 items-center gap-0.5 py-2.5 text-[10px] uppercase tracking-[0.14em] text-white/45"
        >
          <span aria-hidden className="text-sm">☰</span>
          More
        </button>
      </nav>

      <AdminDialog open={moreOpen} onClose={() => setMoreOpen(false)} sheet title="More">
        {[
          ["/adminframe/analytics", "Analytics"],
          ["/adminframe/reviews", reviews ? `Reviews (${reviews} waiting)` : "Reviews"],
          ["/adminframe/applications", applications ? `Applications (${applications} new)` : "Applications"],
          ["/adminframe/about", "Edit About"],
          ["/adminframe/settings", "Settings"],
          ["/adminframe/films/new", "Add film"],
        ].map(([href, label]) => (
          <Link key={href} href={href} className="flex min-h-11 items-center text-sm" onClick={() => setMoreOpen(false)}>{label}</Link>
        ))}
      </AdminDialog>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}

function iconFor(key: string) {
  switch (key) {
    case "dash":
      return "▤";
    case "films":
      return "🎬";
    case "analytics":
      return "▥";
    case "about":
      return "ⓘ";
    case "applications":
      return "▤";
    case "messages":
      return "✉";
    case "settings":
      return "⚙";
    default:
      return "•";
  }
}