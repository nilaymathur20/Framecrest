"use client";

import { useEffect } from "react";

export function allowAdminNavigation() {
  return !document.querySelector('[data-unsaved="true"]') || window.confirm("Leave this page and discard your unsaved changes?");
}

export function useUnsavedChanges(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;

    function unload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    function link(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!(event.target instanceof Element)) return;
      const anchor = event.target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target === "_blank" || anchor.origin !== location.origin ||
        (anchor.pathname === location.pathname && anchor.search === location.search)) return;
      if (!allowAdminNavigation()) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", link, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", link, true);
    };
  }, [dirty]);
}
