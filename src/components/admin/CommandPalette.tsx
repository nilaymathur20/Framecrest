"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminDialog } from "./AdminDialog";
import { allowAdminNavigation } from "./unsaved";

type Hit = { id: string; title: string; hint?: string; kind: string; href: string };

const pages: Hit[] = [
  { id: "dash", title: "Dashboard", kind: "Page", href: "/adminframe/dashboard" },
  { id: "films", title: "All films", kind: "Page", href: "/adminframe/films" },
  { id: "reviews", title: "Moderate film reviews", kind: "Page", href: "/adminframe/reviews" },
  { id: "analytics", title: "Site analytics", kind: "Page", href: "/adminframe/analytics" },
  { id: "about", title: "Edit About", kind: "Page", href: "/adminframe/about" },
  { id: "applications", title: "Review applications", kind: "Page", href: "/adminframe/applications" },
  { id: "messages", title: "Messages", kind: "Page", href: "/adminframe/messages" },
  { id: "settings", title: "Settings", kind: "Page", href: "/adminframe/settings" },
  { id: "new", title: "Add film", kind: "Action", href: "/adminframe/films/new" },
];

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Hit[]>([]);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    const frame = requestAnimationFrame(() => input.current?.focus());
    const get = async (url: string) => {
      const response = await fetch(url, { signal: controller.signal });
      return response.ok ? response.json() : {};
    };
    void Promise.all([get("/api/admin/films"), get("/api/admin/messages")]).then(([films, messages]) => {
      if (controller.signal.aborted) return;
      setItems([
        ...(films.films ?? []).map((film: { id: string; title: string; director?: string }) => ({
          id: film.id, title: film.title, hint: film.director, kind: "Film", href: `/adminframe/films/${film.id}`,
        })),
        ...(messages.messages ?? []).map((message: { id: string; name: string; subject?: string }) => ({
          id: message.id, title: message.subject || message.name, hint: message.name,
          kind: "Message", href: `/adminframe/messages?message=${message.id}`,
        })),
      ]);
    }).catch(() => {}).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); cancelAnimationFrame(frame); };
  }, [open]);

  const hits = [...pages, ...items].filter((hit) =>
    [hit.title, hit.hint, hit.kind].join(" ").toLowerCase().includes(query.trim().toLowerCase())).slice(0, 15);
  const selected = Math.min(active, Math.max(0, hits.length - 1));

  function close() {
    setQuery("");
    setActive(0);
    onClose();
  }

  function go(hit?: Hit) {
    if (!hit || !allowAdminNavigation()) return;
    close();
    router.push(hit.href);
  }

  return (
    <AdminDialog open={open} onClose={close} title="Command search">
      <input ref={input} role="combobox" aria-expanded="true" aria-controls="command-results"
        aria-activedescendant={hits[selected] ? `command-${hits[selected].id}` : undefined}
        value={query} onChange={(event) => { setQuery(event.target.value); setActive(0); }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const next = Math.max(0, Math.min(hits.length - 1, selected + (event.key === "ArrowDown" ? 1 : -1)));
            setActive(next);
            if (hits[next]) document.getElementById(`command-${hits[next].id}`)?.scrollIntoView({ block: "nearest" });
          } else if (event.key === "Enter") { event.preventDefault(); go(hits[selected]); }
        }}
        placeholder="Search films, messages, pages…" aria-label="Search commands" className="admin-input" />
      <ul id="command-results" role="listbox" aria-label="Results" className="mt-2 max-h-[55dvh] overflow-y-auto">
        {hits.map((hit, index) => (
          <li key={hit.id} id={`command-${hit.id}`} role="option" aria-selected={index === selected}>
            <button type="button" tabIndex={-1} onClick={() => go(hit)} onMouseEnter={() => setActive(index)}
              className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left text-sm ${index === selected ? "bg-white/12" : ""}`}>
              <span className="w-16 shrink-0 text-xs text-white/65">{hit.kind}</span><span className="truncate">{hit.title}</span>
            </button>
          </li>
        ))}
      </ul>
      {hits.length === 0 && <p role="status" className="p-3 text-sm text-white/65">{loading ? "Searching…" : "No matches."}</p>}
    </AdminDialog>
  );
}
