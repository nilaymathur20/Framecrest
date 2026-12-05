"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function MessageActions({ id, read }: { id: string; read: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function toggle() {
    setBusy(true);
    await fetch(`/api/admin/messages/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ read: !read }),
    });
    setBusy(false);
    router.refresh();
  }

  async function remove() {
    if (!confirm("Delete this message?")) return;
    setBusy(true);
    await fetch(`/api/admin/messages/${id}`, { method: "DELETE" });
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        className="rounded-none border border-white/15 px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-white/60 disabled:opacity-50 hover:text-white"
      >
        {read ? "Mark unread" : "Mark read"}
      </button>
      <button
        type="button"
        onClick={remove}
        disabled={busy}
        className="rounded-none border border-white/10 px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-white/40 hover:border-red-500/60 hover:text-red-400"
      >
        Delete
      </button>
    </div>
  );
}