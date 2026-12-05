"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useToast } from "./ToastProvider";
import { AdminDialog } from "./AdminDialog";
import type { Message } from "@/types/film";

export function Inbox({ messages }: { messages: Message[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const [changes, setChanges] = useState<Record<string, boolean>>({});
  const [removed, setRemoved] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(new Set<string>());
  const opened = useRef("");
  const rows = messages.filter((message) => !removed.includes(message.id))
    .map((message) => ({ ...message, read: changes[message.id] ?? message.read }));
  const active = rows.find((message) => message.id === params.get("message"));
  const unread = rows.filter((message) => !message.read).length;

  async function mark(message: Message, read: boolean) {
    if (pending.current.has(message.id)) return;
    pending.current.add(message.id);
    setChanges((previous) => ({ ...previous, [message.id]: read }));
    try {
      const response = await fetch(`/api/admin/messages/${message.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ read }),
      });
      if (!response.ok) throw new Error();
      window.dispatchEvent(new Event("admin:unread"));
      router.refresh();
    } catch {
      setChanges((previous) => ({ ...previous, [message.id]: message.read }));
      toast("Could not update the message", { kind: "error" });
    } finally { pending.current.delete(message.id); }
  }

  useEffect(() => {
    if (opened.current === (active?.id ?? "")) return;
    opened.current = active?.id ?? "";
    if (active && !active.read) void mark(active, true);
  });

  function select(id?: string) {
    const url = new URL(location.href);
    if (id) url.searchParams.set("message", id); else url.searchParams.delete("message");
    window.history.pushState(null, "", url);
  }

  async function remove() {
    if (!active || busy) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/messages/${active.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error();
      setRemoved((previous) => [...previous, active.id]);
      setConfirm(false);
      select();
      window.dispatchEvent(new Event("admin:unread"));
      toast("Message deleted");
      router.refresh();
    } catch { toast("Could not delete the message", { kind: "error" }); }
    finally { setBusy(false); }
  }

  return (
    <>
      <p className="mt-1 text-sm text-white/65">{rows.length} messages · {unread} unread</p>
      {!rows.length ? <p className="admin-panel mt-6 p-6 text-white/75">No messages yet.</p> : (
        <div className="mt-6 grid min-h-60 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
          <ul className={`admin-panel divide-y divide-white/10 ${active ? "max-md:hidden" : ""}`}>
            {rows.map((message) => (
              <li key={message.id}>
                <button type="button" onClick={() => select(message.id)} aria-current={active?.id === message.id ? "true" : undefined}
                  className="grid min-h-11 w-full gap-1 p-4 text-left text-sm hover:bg-white/6 aria-current:bg-white/10">
                  <span className={!message.read ? "font-semibold" : "text-white/75"}>
                    {!message.read && <span className="mr-2 inline-block size-2 rounded-full bg-red-bright"><span className="sr-only">Unread</span></span>}
                    {message.name}
                  </span>
                  <span className="truncate">{message.subject || "No subject"}</span>
                  <span className="truncate text-white/65">{message.message}</span>
                </button>
              </li>
            ))}
          </ul>
          {active ? (
            <article className="admin-panel min-w-0 p-4 sm:p-6">
              <button type="button" className="mb-3 min-h-11 text-sm md:hidden" onClick={() => select()}>Back to messages</button>
              <h2 className="text-lg font-semibold">{active.subject || "No subject"}</h2>
              <p className="mt-2 break-all text-sm text-white/75">{active.name} · {active.email}</p>
              <time className="text-xs text-white/65" dateTime={active.createdAt}>{active.createdAt.slice(0, 10)}</time>
              <p className="mt-5 whitespace-pre-wrap break-words text-sm leading-relaxed">{active.message}</p>
              <div className="mt-5 flex flex-wrap gap-3 text-sm">
                <a className="flex min-h-11 items-center rounded-lg border border-white/15 px-3" href={`mailto:${encodeURIComponent(active.email)}?subject=${encodeURIComponent(`Re: ${active.subject || "Framecrest Studios"}`)}`}>Reply</a>
                <button type="button" className="min-h-11 px-3" onClick={() => mark(active, !active.read)}>{active.read ? "Mark unread" : "Mark read"}</button>
                <button type="button" className="min-h-11 px-3 text-red-bright" onClick={() => setConfirm(true)}>Delete</button>
              </div>
            </article>
          ) : <p className="admin-panel hidden p-6 text-sm text-white/65 md:block">Select a message to read it.</p>}
        </div>
      )}
      <AdminDialog open={confirm && Boolean(active)} onClose={() => { if (!busy) setConfirm(false); }} title="Delete message?">
        <button type="button" className="min-h-11 rounded-lg bg-red px-4" disabled={busy} onClick={remove}>{busy ? "Deleting…" : "Delete"}</button>
      </AdminDialog>
    </>
  );
}
