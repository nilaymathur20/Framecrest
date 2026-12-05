"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { FormErrors } from "@/components/FormErrors";
import { FilmCard } from "@/components/FilmCard";
import { FilmDetailsModal } from "@/components/FilmDetailsModal";
import { Hero } from "@/components/HomeFilms";
import { ImageUploader } from "./ImageUploader";
import { useToast } from "./ToastProvider";
import { useUnsavedChanges } from "./unsaved";
import type { Film } from "@/types/film";

const fields = {
  title: { label: "Title", id: "f-title" },
  slug: { label: "Slug", id: "f-slug" },
  status: { label: "Status", id: "f-status" },
  type: { label: "Type", id: "f-type" },
  director: { label: "Director", id: "f-director" },
  writer: { label: "Writer", id: "f-writer" },
  genres: { label: "Genres", id: "f-genres" },
  releaseYear: { label: "Release year", id: "f-releaseYear" },
  cast: { label: "Main cast", id: "f-cast" },
  description: { label: "Description", id: "f-description" },
  thumbnail1: { label: "Thumbnail 1", id: "f-thumbnail1" },
  thumbnail2: { label: "Thumbnail 2", id: "f-thumbnail2" },
  trailerUrl: { label: "Trailer URL", id: "f-trailerUrl" },
  watchUrl: { label: "Watch URL", id: "f-watchUrl" },
} as const;

const pendingImageMessage = "Upload or cancel the selected images before saving.";

const TYPES = ["Short Film", "Micro Drama", "Film", "Web Series"];

export function FilmForm({ film }: { film?: Film }) {
  const router = useRouter();
  const isEdit = Boolean(film);

  const [initial] = useState({
    title: film?.title ?? "",
    slug: film?.slug ?? "",
    status: (film?.status ?? "upcoming") as "upcoming" | "released",
    type: film?.type ?? "",
    director: film?.director ?? "",
    writer: film?.writer ?? "",
    genres: film?.genres.join(", ") ?? "",
    releaseYear: film?.releaseYear?.toString() ?? "",
    cast: film?.cast.join(", ") ?? "",
    description: film?.description ?? "",
    thumbnail1: film?.thumbnail1 ?? "",
    thumbnail2: film?.thumbnail2 ?? "",
    published: film?.published ?? false,
    trailerUrl: film?.trailerUrl ?? "",
    watchUrl: film?.watchUrl ?? "",
    featured: film?.featured ?? false,
    reviewsEnabled: film?.reviewsEnabled ?? true,
    moderationMode: film?.moderationMode ?? "INHERIT",
  });

  const [values, setValues] = useState(initial);
  const { toast } = useToast();
  const form = useRef<HTMLFormElement>(null);
  const request = useRef<{ body: string; key: string } | null>(null);
  const busy = useRef(false);
  const [uploading, setUploading] = useState(0);
  const [selectedImages, setSelectedImages] = useState<Record<string, boolean>>({});
  const [uploadRevision, setUploadRevision] = useState(0);
  const [savePublished, setSavePublished] = useState(film?.published ?? false);
  const [preview, setPreview] = useState<"card" | "expanded" | "hero">("card");
  const [previewSource, setPreviewSource] = useState<"mobile" | "desktop">("desktop");
  const [showPreview, setShowPreview] = useState(false);
  const closePreview = useCallback(() => setShowPreview(false), []);
  const dirty = JSON.stringify(values) !== JSON.stringify(initial) || Object.values(selectedImages).some(Boolean);
  useUnsavedChanges(dirty);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      const save = form.current?.querySelector<HTMLButtonElement>("[data-quick-save]");
      if (save) form.current?.requestSubmit(save);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<"publish" | "draft" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [linksOpen, setLinksOpen] = useState(Boolean(initial.trailerUrl || initial.watchUrl));

  function set<K extends keyof typeof values>(key: K, value: (typeof values)[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy.current || uploading) return;
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const published = submitter instanceof HTMLButtonElement ? submitter.value === "publish" : savePublished;
    const pendingImages = Object.entries(selectedImages).filter(([, selected]) => selected);
    if (pendingImages.length) {
      setAttempt((current) => current + 1);
      setErrors({ _form: pendingImageMessage,
        ...Object.fromEntries(pendingImages.map(([key]) => [key, "Upload this image or cancel the selection"])) });
      return;
    }
    if (savePublished && !published && !window.confirm("Move this film to drafts? It will be removed from the public site.")) return;
    busy.current = true;
    setSubmitting(published ? "publish" : "draft");
    setAttempt((current) => current + 1);
    setErrors({});

    const payload = {
      title: values.title,
      slug: values.slug || undefined,
      status: values.status,
      type: values.type || null,
      director: values.director || null,
      writer: values.writer || null,
      genres: values.genres.split(",").map((s) => s.trim()).filter(Boolean),
      releaseYear: values.releaseYear ? Number(values.releaseYear) : null,
      cast: values.cast.split(",").map((s) => s.trim()).filter(Boolean),
      description: values.description,
      thumbnail1: values.thumbnail1,
      thumbnail2: values.thumbnail2 || null,
      published,
      trailerUrl: values.trailerUrl || null,
      watchUrl: values.watchUrl || null,
      featured: values.featured,
      reviewsEnabled: values.reviewsEnabled,
      moderationMode: values.moderationMode,
      sortOrder: film?.sortOrder ?? 0,
    };

    const url = isEdit ? `/api/admin/films/${film!.id}` : "/api/admin/films";
    const body = JSON.stringify(payload);
    if (request.current?.body !== body) request.current = { body, key: crypto.randomUUID() };
    try {
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": request.current.key },
        body,
      });
      const data = await res.json();
      if (!res.ok) {
        const fieldErrors = { ...data.details, ...data.fields };
        if (fieldErrors.trailerUrl || fieldErrors.watchUrl) setLinksOpen(true);
        setErrors({ _form: data.error ?? "Failed to save.", ...fieldErrors });
        return;
      }
      setSavePublished(published);
      toast(published ? "Film published" : "Draft saved");
      setValues(initial);
      router.push("/adminframe/films");
      router.refresh();
    } catch {
      setErrors({ _form: "Could not save the film. Retry to finish saving." });
    } finally {
      busy.current = false;
      setSubmitting(null);
    }
  }

  const previewFilm: Film = {
    id: "editor-preview",
    slug: values.slug,
    title: values.title || "Untitled film",
    status: values.status,
    type: values.type || null,
    director: values.director || null,
    writer: values.writer || null,
    genres: values.genres.split(",").map((value) => value.trim()).filter(Boolean),
    cast: values.cast.split(",").map((value) => value.trim()).filter(Boolean),
    releaseYear: values.releaseYear ? Number(values.releaseYear) : null,
    description: values.description,
    thumbnail1: values.thumbnail1,
    thumbnail2: values.thumbnail2,
    trailerUrl: previewUrl(values.trailerUrl),
    watchUrl: previewUrl(values.watchUrl),
    published: values.published,
    featured: values.featured,
    sortOrder: film?.sortOrder ?? 0,
    createdAt: film?.createdAt ?? "",
    updatedAt: film?.updatedAt ?? "",
  };

  const livePreview = (variant: "mobile" | "desktop") => (
    <div className="min-w-0 space-y-3">
      <div className="flex gap-2" aria-label="Preview mode">
        {(["card", "expanded", "hero"] as const).map((mode) => (
          <button key={mode} type="button" aria-pressed={preview === mode} className="min-h-11 rounded-lg border border-white/15 px-3 capitalize aria-pressed:bg-white aria-pressed:text-black"
            onClick={() => { setPreview(mode); setPreviewSource(variant); setShowPreview(mode === "expanded"); }}>{mode}</button>
        ))}
      </div>
      {preview === "hero" ? (
        <div className="editor-hero-preview overflow-hidden rounded-xl border border-white/10">
          <Hero film={previewFilm} preview={false} onView={() => { setPreviewSource(variant); setShowPreview(true); }} />
        </div>
      ) : <FilmCard film={{ ...previewFilm, id: `editor-preview-${variant}` }} onView={() => { setPreviewSource(variant); setShowPreview(true); }} />}
    </div>
  );

  return (
    <form ref={form} onSubmit={handleSubmit} data-unsaved={dirty} aria-busy={submitting !== null} className="mx-auto max-w-7xl">
      <header className="sticky top-14 z-10 -mx-2 mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-admin-bg px-2 py-3">
        <div>
          <h1 className="text-2xl font-semibold">{isEdit ? "Edit film" : "Add film"}</h1>
          <p className="text-sm text-white/75">
            {savePublished ? "Published" : "Draft"}{dirty ? " · Unsaved changes" : ""}
          </p>
          {uploading > 0 && <p role="status" className="text-sm text-white/85">Uploading {uploading === 1 ? "an image" : "images"}…</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={Boolean(submitting) || uploading > 0} className="min-h-11 px-3 text-sm" onClick={() => {
            if (!dirty || confirm("Discard your unsaved changes?")) {
              setValues(initial);
              setErrors({});
              setSelectedImages({});
              setUploadRevision((current) => current + 1);
            }
          }}>Discard</button>
          <button type="submit" data-quick-save value={savePublished ? "publish" : "draft"} className="hidden" tabIndex={-1}>Save</button>
          <button type="submit" value="draft" disabled={Boolean(submitting) || uploading > 0} className="min-h-11 rounded-lg border border-white/20 px-3 text-sm disabled:opacity-50">{submitting === "draft" ? "Saving draft…" : savePublished ? "Move to draft" : "Save draft"}</button>
          <button type="submit" value="publish" disabled={Boolean(submitting) || uploading > 0} className="min-h-11 rounded-lg bg-red px-4 text-sm disabled:opacity-50">
            {submitting === "publish" ? "Saving…" : savePublished ? "Save changes" : "Publish"}
          </button>
          <kbd className="hidden text-xs text-white/65 sm:inline">Ctrl/⌘ S</kbd>
        </div>
      </header>
      {errors._form && (
        <FormErrors key={attempt} title="Film not saved" message={errors._form === "Validation failed" ? undefined : errors._form}
          errors={errors} fields={fields} />
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <details className="admin-panel p-4 lg:hidden">
          <summary className="cursor-pointer py-2 font-medium">Live preview</summary>
          {livePreview("mobile")}
        </details>
        <fieldset disabled={Boolean(submitting)} className="min-w-0 space-y-6">
          <legend className="sr-only">Film information</legend>
      <h2 className="text-lg font-semibold">Film details</h2>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field id={fields.title.id} label="Title" value={values.title} onChange={(v) => set("title", v)} error={errors.title} />
        <Field id={fields.slug.id} label="Slug" value={values.slug} onChange={(v) => set("slug", v)} error={errors.slug} placeholder="auto-generated if blank" />
        <div>
          <label htmlFor={fields.status.id} className="mb-2 block text-sm text-white/75">Status</label>
          <select
            id={fields.status.id} aria-invalid={Boolean(errors.status)} aria-describedby={errors.status ? fields.status.id + "-error" : undefined}
            value={values.status}
            onChange={(e) => set("status", e.target.value as "upcoming" | "released")}
            className="w-full border border-white/15 bg-neutral-950 px-4 py-3 text-sm text-white focus:border-white/40 focus:outline-none"
          >
            <option value="upcoming">Upcoming</option>
            <option value="released">Released</option>
          </select>
          {errors.status && <p id={fields.status.id + "-error"} className="field-error">{errors.status}</p>}
        </div>
        <div>
          <label htmlFor={fields.type.id} className="mb-2 block text-sm text-white/75">Type</label>
          <select
            id={fields.type.id} aria-invalid={Boolean(errors.type)} aria-describedby={errors.type ? fields.type.id + "-error" : undefined}
            value={values.type}
            onChange={(e) => set("type", e.target.value)}
            className="w-full border border-white/15 bg-neutral-950 px-4 py-3 text-sm text-white focus:border-white/40 focus:outline-none"
          >
            <option value="">Choose a film type</option>
            {TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          {errors.type && <p id={fields.type.id + "-error"} className="field-error">{errors.type}</p>}
        </div>
        <Field id={fields.director.id} label="Director" value={values.director} onChange={(v) => set("director", v)} error={errors.director} />
        <Field id={fields.writer.id} label="Writer" value={values.writer} onChange={(v) => set("writer", v)} error={errors.writer} />
        <Field id={fields.releaseYear.id} label="Release year" value={values.releaseYear} onChange={(v) => set("releaseYear", v)} type="number" placeholder="2027" error={errors.releaseYear} />
        <Field id={fields.genres.id} label="Genres (comma separated)" value={values.genres} onChange={(v) => set("genres", v)} error={errors.genres} />
        <Field id={fields.cast.id} label="Main cast (comma separated)" value={values.cast} onChange={(v) => set("cast", v)} error={errors.cast} />
      </div>

      <div>
        <label htmlFor={fields.description.id} className="mb-2 block text-sm text-white/75">
          Description
        </label>
        <textarea id={fields.description.id} aria-invalid={Boolean(errors.description)}
          aria-describedby={errors.description ? fields.description.id + "-error" : undefined}
          value={values.description}
          onChange={(e) => set("description", e.target.value)}
          rows={5}
          maxLength={20000}
          className="w-full resize-y border border-white/15 bg-neutral-950 px-4 py-3 text-sm leading-relaxed text-white placeholder:text-white/25 focus:border-white/40 focus:outline-none"
        />
        <p className="mt-1 text-xs text-white/60">{values.description.length.toLocaleString()} / 20,000</p>
        {errors.description && <p id={fields.description.id + "-error"} className="field-error">{errors.description}</p>}
      </div>

      <h2 className="text-lg font-semibold">Thumbnails</h2>
      <div className="grid gap-5 sm:grid-cols-2">
        {(["thumbnail1", "thumbnail2"] as const).map((key, index) => (
          <ImageUploader key={key + uploadRevision} inputId={fields[key].id} label={`Thumbnail ${index + 1}`} folder="films" value={values[key]}
            onChange={(value) => set(key, value)} error={errors[key]}
            onPending={(pending) => {
              setSelectedImages((current) => ({ ...current, [key]: pending }));
              setErrors((current) => {
                const next = { ...current, [key]: "" };
                if (next._form === pendingImageMessage && !next.thumbnail1 && !next.thumbnail2) next._form = "";
                return next;
              });
            }}
            onBusy={(active) => setUploading((count) => count + (active ? 1 : -1))} />
        ))}
      </div>
      <details open={linksOpen} onToggle={(event) => setLinksOpen(event.currentTarget.open)}>
        <summary className="flex min-h-11 items-center gap-2 text-lg font-semibold">Trailer and watch links <span className="text-sm font-normal text-white/65">(optional)</span></summary>
        <div className="mt-2 grid gap-5 sm:grid-cols-2">
        <Field id={fields.trailerUrl.id} label="Trailer URL" value={values.trailerUrl} onChange={(value) => set("trailerUrl", value)} error={errors.trailerUrl} type="url" />
        <Field id={fields.watchUrl.id} label="Watch URL" value={values.watchUrl} onChange={(value) => set("watchUrl", value)} error={errors.watchUrl} type="url" />
        </div>
      </details>
      <h2 className="text-lg font-semibold">Visibility</h2>
      <fieldset className="review-box space-y-2">
        <legend className="font-bold">Reviews</legend>
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={values.reviewsEnabled}
          onChange={(event) => set("reviewsEnabled", event.target.checked)} /> Allow reviews after release</label>
        <label className="block">Moderation mode<select className="review-input" value={values.moderationMode}
          onChange={(event) => set("moderationMode", event.target.value as typeof values.moderationMode)}>
          <option value="INHERIT">Use site default</option><option value="OPEN">Publish immediately</option><option value="APPROVE">Approve first</option>
        </select></label>
        {film && <><p>{film.ratingCount ?? 0} published ratings{film.ratingCount && film.ratingSum ? " · " + (film.ratingSum / film.ratingCount).toFixed(1) + " / 5" : ""}</p>
          <ul className="flex flex-wrap gap-3" aria-label="Star distribution">{[5, 4, 3, 2, 1].map((star) =>
            <li key={star}>{star} ★ {((film.ratingDist ?? {}) as Record<string, number>)[star] ?? 0}</li>)}</ul>
          <a className="inline-flex min-h-11 items-center underline" href={"/adminframe/reviews?filmId=" + film.id}>Moderate reviews</a></>}
      </fieldset>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" checked={values.featured} onChange={(event) => set("featured", event.target.checked)} />
        Featured on the home page when published
      </label>
        </fieldset>
        <aside className="hidden self-start lg:sticky lg:top-36 lg:block">
          <h2 className="mb-3 text-lg font-semibold">Live preview</h2>
          {livePreview("desktop")}
        </aside>
      </div>
      <FilmDetailsModal film={{ ...previewFilm, id: `editor-preview-${previewSource}` }} open={showPreview} onClose={closePreview} />
    </form>
  );

}

function previewUrl(value: string) {
  return /^https?:\/\//i.test(value) ? value : null;
}

function Field({
  id,
  label,
  value,
  onChange,
  error,
  required,
  type = "text",
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  required?: boolean;
  type?: string;
  placeholder?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-[10px] uppercase tracking-[0.22em] text-white/45">
        {label} {required && <span className="text-[#e10600]">*</span>}
      </label>
      <input
        id={id}
        aria-invalid={Boolean(error)} aria-describedby={error ? id + "-error" : undefined}
        type={type}
        required={required}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full border border-white/15 bg-neutral-950 px-4 py-3 text-sm text-white placeholder:text-white/20 focus:border-white/40 focus:outline-none"
      />
      {error && <p id={id + "-error"} className="field-error">{error}</p>}
    </div>
  );
}
