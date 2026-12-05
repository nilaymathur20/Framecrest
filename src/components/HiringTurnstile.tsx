"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

type Widgets = {
  render: (element: HTMLElement, config: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
const widget = () => (window as Window & { turnstile?: Widgets }).turnstile;

export function HiringTurnstile({ siteKey, onToken, action = "hiring" }: { siteKey: string; action?: "hiring" | "reviews" | "contact"; onToken: (token: string) => void }) {
  const element = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState(false);
  useEffect(() => {
    const provider = widget();
    if (!ready || !provider || !element.current) return;
    const id = provider.render(element.current, {
      sitekey: siteKey, action, size: "flexible",
      callback: onToken,
      "expired-callback": () => onToken(""),
      "error-callback": () => { onToken(""); setProblem(true); },
    });
    return () => { provider.remove(id); };
  }, [action, onToken, ready, siteKey]);

  return (
    <div>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setReady(true)} onError={() => setProblem(true)} />
      <div ref={element} />
      {problem && <p role="alert" className="field-error">The spam check could not load. Refresh and try again.</p>}
    </div>
  );
}
