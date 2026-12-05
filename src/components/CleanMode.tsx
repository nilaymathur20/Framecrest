"use client";

import { useEffect, useState } from "react";

export function CleanMode() {
  const [enabled, setEnabled] = useState(false);
  const [automatic, setAutomatic] = useState(false);

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const contrast = matchMedia("(prefers-contrast: more)");
    const update = () => setAutomatic(motion.matches || contrast.matches);
    update();
    setEnabled(localStorage.getItem("framecrest-clean") === "true");
    motion.addEventListener("change", update);
    contrast.addEventListener("change", update);
    return () => {
      motion.removeEventListener("change", update);
      contrast.removeEventListener("change", update);
    };
  }, []);

  useEffect(() => {
    if (enabled || automatic) document.documentElement.dataset.grunge = "off";
    else delete document.documentElement.dataset.grunge;
    window.dispatchEvent(new Event("framecrest-grunge"));
  }, [enabled, automatic]);

  return <button className="brut-toggle" type="button" aria-pressed={enabled || automatic} disabled={automatic}
    onClick={() => {
      localStorage.setItem("framecrest-clean", String(!enabled));
      setEnabled(!enabled);
    }}>Clean mode · {enabled || automatic ? "On" : "Off"}</button>;
}
