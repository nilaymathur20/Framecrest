"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function AnalyticsRealtime({ initial, refreshReport }: { initial: number; refreshReport: boolean }) {
  const router = useRouter();
  const [active, setActive] = useState(initial);

  useEffect(() => {
    const controller = new AbortController();
    const interval = window.setInterval(async () => {
      if (document.hidden) return;
      if (refreshReport) { router.refresh(); return; }
      try {
        const response = await fetch("/api/admin/analytics/realtime", { signal: controller.signal });
        if (response.ok) {
          const data = await response.json();
          if (typeof data.active === "number") setActive(data.active);
        }
      } catch { /* Keep the last available count. */ }
    }, 30000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, [refreshReport, router]);

  return (
    <section className="admin-panel p-4">
      <h2 className="text-lg font-semibold">Right now</h2>
      <p className="my-3 font-giant text-4xl tabular-nums">{(refreshReport ? initial : active).toLocaleString("en-IN")}</p>
      <p className="text-sm text-white/75">Estimated active visitors in the last 5 minutes.</p>
    </section>
  );
}
