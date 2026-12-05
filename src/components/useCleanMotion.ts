"use client";

import { useSyncExternalStore } from "react";
import { useReducedMotion } from "framer-motion";

function subscribe(notify: () => void) {
  const contrast = matchMedia("(prefers-contrast: more)");
  contrast.addEventListener("change", notify);
  window.addEventListener("framecrest-grunge", notify);
  return () => {
    contrast.removeEventListener("change", notify);
    window.removeEventListener("framecrest-grunge", notify);
  };
}

function getCleanMode() {
  return document.documentElement.dataset.grunge === "off" || matchMedia("(prefers-contrast: more)").matches;
}

const getServerSnapshot = () => false;

export function useCleanMotion() {
  const clean = useSyncExternalStore(subscribe, getCleanMode, getServerSnapshot);
  return Boolean(useReducedMotion()) || clean;
}
