"use client";

import { useState } from "react";
import { campaignMedia, campaignSources } from "@/lib/analytics-shared";

export function AnalyticsCampaign({ films, origin }: { films: { id: string; slug: string; title: string }[]; origin: string }) {
  const [link, setLink] = useState("");
  const [status, setStatus] = useState("");
  if (!films.length) return <p className="text-sm text-white/75">Publish a film to build a campaign link.</p>;

  return (
    <form className="space-y-3" onSubmit={(event) => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      const slug = String(values.get("film"));
      const url = new URL("/", origin);
      url.search = new URLSearchParams({
        film: slug, utm_campaign: slug, utm_source: String(values.get("source")), utm_medium: String(values.get("medium")),
      }).toString();
      url.hash = "films";
      setLink(url.href);
      setStatus("");
    }}>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-sm">Film<select name="film" className="admin-input">
          {films.map((film) => <option key={film.id} value={film.slug}>{film.title}</option>)}
        </select></label>
        <label className="grid gap-1 text-sm">Source<select name="source" className="admin-input">
          {campaignSources.map((source) => <option key={source}>{source}</option>)}
        </select></label>
        <label className="grid gap-1 text-sm">Medium<select name="medium" className="admin-input">
          {campaignMedia.map((medium) => <option key={medium}>{medium}</option>)}
        </select></label>
      </div>
      <button type="submit" className="brut-toggle">Build campaign link</button>
      {link && <div className="grid gap-2">
        <label className="grid gap-1 text-sm">Campaign link<input className="admin-input" readOnly value={link} onFocus={(event) => event.currentTarget.select()} /></label>
        <button type="button" className="brut-toggle w-fit" onClick={async () => {
          try { await navigator.clipboard.writeText(link); setStatus("Link copied."); }
          catch { setStatus("Select the link above to copy it."); }
        }}>Copy link</button>
        <p role="status" className="text-sm">{status}</p>
      </div>}
    </form>
  );
}
