"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { analyticsPreferenceEvent } from "@/lib/analytics-preference";
import { track } from "./track";

let previousPage: string | null = null;

export function SiteAnalytics() {
  const pathname = usePathname();

  useEffect(() => {
    const view = () => { if (previousPage !== pathname && track("pageview")) previousPage = pathname; };
    view();
    window.addEventListener(analyticsPreferenceEvent, view);
    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-track]") : null;
      if (target?.dataset.track === "social_click") track("social_click", undefined, target.dataset.platform);
    };
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener(analyticsPreferenceEvent, view);
      document.removeEventListener("click", onClick);
    };
  }, [pathname]);

  return null;
}
