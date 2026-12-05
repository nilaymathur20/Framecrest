"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const DEFAULT_KEYS = ["instagram", "youtube", "x"];

export function SettingsForm({
  contactEmail,
  tagline,
  socialLinks,
}: {
  contactEmail: string;
  tagline: string;
  socialLinks: Record<string, string>;
}) {
  const router = useRouter();
  const [siteTagline, setSiteTagline] = useState(tagline);
  const [network, setNetwork] = useState("");
  const [email, setEmail] = useState(contactEmail);
  const [links, setLinks] = useState<Record<string, string>>(Object.keys(socialLinks).length ? socialLinks : Object.fromEntries(DEFAULT_KEYS.map((key) => [key, ""])));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const keys = Object.keys(links);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setSaved(false);

    // Drop empty links so the footer only shows real ones.
    const cleaned: Record<string, string> = {};
    for (const [k, v] of Object.entries(links)) {
      const val = v.trim();
      if (val) cleaned[k] = val;
    }

    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contactEmail: email || null, socialLinks: cleaned, tagline: siteTagline }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);

    if (!res.ok) {
      setErrors(data.details ?? { _form: data.error ?? "Failed to save." });
      return;
    }
    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {errors._form && (
        <p className="rounded-sm border border-red-500/40 bg-red-500/10 p-3 text-sm text-[#ff8a8a]">
          {errors._form}
        </p>
      )}

      <div className="admin-panel p-4">
        <label className="mb-2 block text-[10px] uppercase tracking-[0.22em] text-white/45">Contact email</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full border border-white/15 bg-neutral-950 px-4 py-3 text-sm text-white focus:border-white/40 focus:outline-none"
        />
        {errors.contactEmail && <p className="mt-1 text-xs text-[#ff6b6b]">{errors.contactEmail}</p>}
      </div>

      <div className="admin-panel p-4">
        <label className="mb-2 block text-[10px] uppercase tracking-[0.22em] text-white/45">Social links</label>
        <div className="flex flex-col gap-3">
          {keys.map((k) => (
            <div key={k}>
              <input
                value={links[k] ?? ""}
                onChange={(e) => setLinks((s) => ({ ...s, [k]: e.target.value }))}
                placeholder={`https://… (${k})`}
                className="w-full border border-white/15 bg-neutral-950 px-4 py-3 text-sm text-white placeholder:text-white/20 focus:border-white/40 focus:outline-none"
              />
              <button type="button" className="min-h-11 text-sm" aria-label={`Remove ${k}`} onClick={() => setLinks(({ [k]: _removed, ...rest }) => rest)}>Remove</button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <input aria-label="Social platform name" className="admin-input flex-1" value={network} onChange={(event) => setNetwork(event.target.value)} placeholder="Platform name" />
            <button type="button" className="min-h-11 px-3 text-sm" onClick={() => {
              const key = network.trim().toLowerCase();
              if (/^[a-z0-9][a-z0-9 _-]{0,39}$/.test(key)) { setLinks((current) => ({ ...current, [key]: current[key] ?? "" })); setNetwork(""); }
            }}>Add link</button>
          </div>
        </div>
      </div>

      <label className="admin-panel grid gap-2 p-4 text-sm">
        Site tagline
        <input required maxLength={180} className="admin-input" value={siteTagline} onChange={(event) => setSiteTagline(event.target.value)} />
        {errors.tagline && <span className="text-red-bright">{errors.tagline}</span>}
      </label>
      <section className="admin-panel p-4">
        <h2 className="font-semibold">Account</h2>
        <p className="mt-2 text-sm text-white/70">Generate a new bcrypt hash with the password script, update ADMIN_PASSWORD_HASH in the server environment, and restart the app.</p>
      </section>
      <div className="flex items-center gap-3 border-t border-white/10 pt-5">
        <button
          type="submit"
          disabled={saving}
          className="rounded-none bg-white px-6 py-2.5 text-[11px] uppercase tracking-[0.22em] text-black disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save settings"}
        </button>
        {saved && <span className="text-[11px] text-white/50">Saved ✓</span>}
      </div>
    </form>
  );
}