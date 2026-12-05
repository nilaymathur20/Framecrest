"use client";

import { useState } from "react";
import { AdminDialog } from "./AdminDialog";

type FileItem = { id: string; filename: string; kind: string; mime: string; size: number };

export function HiringAttachments({ applicationId, files }: { applicationId: string; files: FileItem[] }) {
  const [photo, setPhoto] = useState<FileItem | null>(null);
  const [missing, setMissing] = useState(false);
  const path = (file: FileItem) => `/api/admin/applications/${applicationId}/files/${file.id}`;
  return <section className="admin-panel p-4">
    <h2 className="text-xl font-semibold">Private files</h2>
    {files.length === 0 ? <p className="mt-2 text-sm text-white/75">No files attached.</p> : <ul className="mt-2 divide-y divide-white/25">
      {files.map((file) => <li key={file.id} className="flex flex-wrap items-center gap-2 py-2">
        <div className="min-w-0 flex-1">
          <p className="break-all">{file.filename}</p><p className="text-xs text-white/70">{file.kind} · {Math.ceil(file.size / 1024)} KB</p>
        </div>
        {file.mime.startsWith("image/") ?
          <button type="button" className="brut-toggle" onClick={() => { setMissing(false); setPhoto(file); }}>View image</button> :
          <a className="brut-toggle" href={path(file)} target="_blank" rel="noopener noreferrer">View PDF</a>}
        <a className="brut-toggle" href={path(file) + "?download=1"}>Download</a>
      </li>)}
    </ul>}
    <AdminDialog open={Boolean(photo)} onClose={() => setPhoto(null)} title={photo?.filename ?? "Private image"}>
      {photo && (missing ? <p role="alert">The image is unavailable. Try the download link.</p> :
        <img src={path(photo)} alt={photo.filename} onError={() => setMissing(true)} className="mx-auto max-h-[66dvh] object-contain" />)}
    </AdminDialog>
  </section>;
}
