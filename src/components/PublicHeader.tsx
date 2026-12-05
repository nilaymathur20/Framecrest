"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { FramecrestMark } from "./FramecrestMark";

const LINKS = [
  { href: "/#films", label: "Films" },
  { href: "/#about", label: "About" },
  { href: "/contact", label: "Contact" },
];

/**
 * Public header.
 *
 * Transparent over the hero, turning solid black with a subtle blur after
 * scrolling past it. Large serif full-screen menu on mobile. The current
 * section gets a short red underline. The admin panel never uses this, so it
 * stays unlinked from the public navigation.
 */
export function PublicHeader() {
  const pathname = usePathname();
  const [section, setSection] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const hero = document.querySelector(".hero");
      setScrolled(hero ? hero.getBoundingClientRect().bottom < 72 : true);
      const current = LINKS.find(({ href }) => {
        const bounds = document.getElementById(href.slice(2))?.getBoundingClientRect();
        return bounds && bounds.top < innerHeight * 0.45 && bounds.bottom > innerHeight * 0.45;
      });
      setSection(current?.href ?? "");
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [pathname]);

  // Lock body scroll while the mobile menu is open.
  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [menuOpen]);

  // Escape closes the menu.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const solid = scrolled || menuOpen;

  return (
    <>
      <header
        className={`studio-nav fixed inset-x-0 top-0 z-40 transition-[background-color,border-color,backdrop-filter] duration-500 ${
          solid
            ? "border-b border-white/10 bg-black"
            : "border-b border-transparent bg-transparent"
        }`}
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-4">
          <Link
            href="/"
            aria-label="Framecrest Studios — home"
            className="rounded-sm"
            onClick={() => setMenuOpen(false)}
          >
            <FramecrestMark />
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-8 sm:flex">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-current={(section === l.href || pathname === l.href) ? "location" : undefined}
                className={`group relative text-xs uppercase tracking-[0.22em] transition-colors ${
                  solid ? "text-white/70 hover:text-white" : "text-white/80 hover:text-white"
                }`}
              >
                {l.label}
                <span className="absolute -bottom-1.5 left-0 h-px w-0 bg-[#e10600] transition-[width] duration-500 group-hover:w-full group-aria-current:w-full" />
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-white/20 text-white sm:hidden"
            >
              <span aria-hidden className="text-lg leading-none">
                {menuOpen ? "×" : "☰"}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Full-screen mobile menu */}
      <div
        id="mobile-menu"
        data-open={menuOpen}
        className={`fixed inset-0 z-30 flex flex-col justify-center bg-black px-8 transition-[opacity,visibility] duration-300 sm:hidden ${
          menuOpen ? "visible opacity-100" : "invisible opacity-0"
        }`}
        aria-hidden={!menuOpen}
      >
        <nav aria-label="Mobile" className="flex flex-col gap-1">
          {LINKS.map((l, i) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setMenuOpen(false)}
              style={{ transitionDelay: menuOpen ? `${80 + i * 60}ms` : "0ms" }}
              className="font-display py-3 text-4xl font-light text-white/90 transition-[opacity,transform] duration-500 hover:text-[#ff3b30] motion-reduce:transform-none"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <p className="absolute bottom-8 left-8 text-[10px] uppercase tracking-[0.3em] text-white/30">
          Framecrest Studios
        </p>
      </div>
    </>
  );
}

export default PublicHeader;