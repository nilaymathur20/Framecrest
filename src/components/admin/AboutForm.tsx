"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AboutSection } from "@/components/AboutSection";
import { defaultAbout } from "@/components/about-defaults";
import { ImageUploader } from "./ImageUploader";
import { useToast } from "./ToastProvider";
import { useUnsavedChanges } from "./unsaved";

export function AboutForm({ about }: { about: typeof defaultAbout }) {
  const router = useRouter();
  const { toast } = useToast();
  const [baseline, setBaseline] = useState(about);
  const [values, setValues] = useState(about);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const dirty = JSON.stringify(baseline) !== JSON.stringify(values);
  useUnsavedChanges(dirty);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving || uploading) return;
    setSaving(true);
    setErrors({});
    try {
      const response = await fetch("/api/admin/about", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
      });
      const data = await response.json();
      if (!response.ok) {
        setErrors({ _form: data.error, ...data.fields, ...data.details });
        return;
      }
      setBaseline(values);
      toast("About section saved");
      router.refresh();
    } catch {
      setErrors({ _form: "Could not save the About section." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form data-unsaved={dirty} onSubmit={save} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="admin-panel space-y-4 p-4 sm:p-6">
        {errors._form && <p role="alert" className="text-sm text-red-bright">{errors._form}</p>}
        {([["heading", "Heading"], ["founderName", "Founder name"], ["role", "Role"], ["quote", "Pull quote"]] as const).map(([field, label]) => (
          <label key={field} className="grid gap-2 text-sm">
            {label}
            <input required className="admin-input" value={values[field]} onChange={(event) => setValues({ ...values, [field]: event.target.value })} />
            {errors[field] && <span className="text-red-bright">{errors[field]}</span>}
          </label>
        ))}
        <label className="grid gap-2 text-sm">Body text
          <span className="text-white/65">Separate paragraphs with a blank line. Use **bold** or *italic* for emphasis.</span>
          <textarea className="admin-input" value={values.body} rows={10} onChange={(event) => setValues({ ...values, body: event.target.value })} />
          {errors.body && <span className="text-red-bright">{errors.body}</span>}
        </label>
        <ImageUploader label="Founder photo" folder="about" value={values.photoUrl ?? ""} error={errors.photoUrl}
          onBusy={setUploading} onChange={(value) => setValues((current) => ({ ...current, photoUrl: value || null }))} />
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={saving || uploading} className="min-h-11 rounded-lg bg-red px-4 text-sm disabled:opacity-50">{saving ? "Saving…" : "Save About"}</button>
          <button type="button" className="min-h-11 px-3 text-sm" onClick={() => setValues({ ...defaultAbout, photoUrl: values.photoUrl })}>Reset copy to default</button>
        </div>
      </div>
      <aside className="min-w-0 self-start lg:sticky lg:top-20">
        <h2 className="mb-3 font-medium">Live preview</h2>
        <div className="overflow-hidden rounded-xl border border-white/10 bg-black [&_section]:py-8">
          <AboutSection about={{ id: "about-preview", updatedAt: "", ...values }} />
        </div>
      </aside>
    </form>
  );
}
