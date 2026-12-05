"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { analyticsCookie, analyticsPreference, analyticsPreferenceEvent, analyticsPrivacySignal } from "@/lib/analytics-preference";

function subscribe(change: () => void) {
  window.addEventListener(analyticsPreferenceEvent, change);
  return () => window.removeEventListener(analyticsPreferenceEvent, change);
}

function visibility() {
  return analyticsPrivacySignal() ? "protected" : analyticsPreference() ?? "undecided";
}

export function AnalyticsConsent({ preview }: { preview: boolean }) {
  const state = useSyncExternalStore(subscribe, visibility, () => "loading");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(false);

  function choose(value: "allow" | "deny") {
    document.cookie = `${analyticsCookie}=${value}; Path=/; Max-Age=15552000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    if (analyticsPreference() !== value) { setError(true); return; }
    setEditing(false);
    setError(false);
    window.dispatchEvent(new Event(analyticsPreferenceEvent));
    document.getElementById("analytics-settings")?.focus({ preventScroll: true });
  }

  return <>
    <button id="analytics-settings" type="button" className="consent-link" aria-expanded={editing || state === "undecided"}
      aria-controls="analytics-consent" onClick={() => setEditing((value) => !value)}>Cookie settings</button>
    <section id="analytics-consent" aria-labelledby="analytics-consent-title" className="consent-banner"
      hidden={!editing && state !== "undecided"}>
      <h2 id="analytics-consent-title">Analytics preferences</h2>
      {state === "protected" ? <p>Your browser’s privacy signal keeps analytics off.</p> :
        <p>{preview ? "Analytics collection is disabled in this local preview. A cookie can remember your test choice."
          : "Optional first-party analytics helps us understand how the site is used. A cookie remembers your choice."} <Link href="/privacy#analytics">Privacy policy</Link></p>}
      <div className="flex flex-wrap gap-2">
        {state === "protected" ? <button className="review-control" onClick={() => setEditing(false)}>Close</button> : <>
          <button className="review-control" onClick={() => choose("deny")}>Reject analytics</button>
          <button className="review-control" onClick={() => choose("allow")}>Allow analytics</button>
        </>}
      </div>
      {error && <p role="alert">Your browser blocked the preference cookie. Analytics will stay off unless you previously allowed it.</p>}
    </section>
  </>;
}
