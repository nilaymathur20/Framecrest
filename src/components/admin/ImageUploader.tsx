"use client";

import { useEffect, useId, useRef, useState } from "react";
import { uploadImage } from "./upload-image";

export function ImageUploader({ label, folder, value, onChange, onBusy, onPending, error, inputId }: {
  label: string;
  inputId?: string;
  folder: "films" | "about";
  value: string;
  onChange: (value: string) => void;
  onPending?: (pending: boolean) => void;
  onBusy?: (busy: boolean) => void;
  error?: string;
}) {
  const generatedId = useId();
  const id = inputId ?? generatedId;
  const busy = useRef(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [cropX, setCropX] = useState(50);
  const [cropY, setCropY] = useState(50);
  const [progress, setProgress] = useState<number | null>(null);
  const [failure, setFailure] = useState("");
  const aspect = folder === "films" ? "aspect-video" : "aspect-[4/5] max-w-48";

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function pick(next: File | undefined) {
    if (!next || busy.current) return;
    setFile(next);
    onPending?.(true);
    setFailure("");
    setCropX(50);
    setCropY(50);
  }

  async function upload() {
    if (!file || busy.current) return;
    busy.current = true;
    setFailure("");
    setProgress(-1);
    onBusy?.(true);
    try {
      onChange(await uploadImage(file, folder, setProgress, cropX, cropY));
      setFile(null);
      setPreview("");
      onPending?.(false);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      busy.current = false;
      setProgress(null);
      onBusy?.(false);
    }
  }

  return (
    <fieldset className="min-w-0 space-y-3" onPaste={(event) => {
      const image = Array.from(event.clipboardData.files).find((item) => item.type.startsWith("image/"));
      if (image) { event.preventDefault(); pick(image); }
    }}>
      <legend className="pb-2 text-sm font-medium">{label}</legend>
      <div className="rounded-xl border border-dashed border-white/25 bg-black/20 p-3"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => { event.preventDefault(); pick(event.dataTransfer.files[0]); }}>
        {((file && preview) || value) && (
          <img src={(file && preview) || value} alt="" className={`w-full rounded-lg object-cover ${aspect}`}
            style={{ objectPosition: `${cropX}% ${cropY}%` }} />
        )}
        <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-2 text-sm text-white/80">
          {value ? "Replace image" : "Choose, drop, or paste an image"}
          <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" disabled={progress !== null}
            onChange={(event) => { pick(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
        </label>
        {file && (
          <div className="grid gap-2 text-sm">
            <p className="break-all">{file.name} · selected for upload</p>
            <label>Horizontal crop <input type="range" value={cropX} onChange={(event) => setCropX(+event.target.value)} /></label>
            <label>Vertical crop <input type="range" value={cropY} onChange={(event) => setCropY(+event.target.value)} /></label>
            <button type="button" className="min-h-11 text-left text-red-bright" onClick={upload} disabled={progress !== null}>
              {failure ? "Retry upload" : "Upload image"}
            </button>
            <button type="button" className="min-h-11 text-left" onClick={() => { setFile(null); setFailure(""); onPending?.(false); }} disabled={progress !== null}>Cancel selection</button>
          </div>
        )}
        {progress !== null && (
          <div>
            <p role="status" className="text-sm">{progress < 0 ? "Preparing image…" : progress === 100 ? "Finishing upload…" : "Uploading image…"}</p>
            <progress className="w-full" aria-label={`${label} upload progress`} value={progress < 0 ? undefined : progress} max={100} />
          </div>
        )}
      </div>
      <label htmlFor={id} className="block text-sm">Image URL</label>
      <input id={id} aria-invalid={Boolean(error)} aria-describedby={error ? id + "-error" : undefined} className="admin-input" type="url" value={value} onChange={(event) => onChange(event.target.value)} />
      {value && <button type="button" className="min-h-11 text-sm text-white/70" onClick={() => onChange("")}>Remove image</button>}
      {failure && <p role="alert" className="field-error">{failure}</p>}
      {error && <p id={id + "-error"} className="field-error">{error}</p>}
    </fieldset>
  );
}
