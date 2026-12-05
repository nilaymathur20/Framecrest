import { encode } from "blurhash";

export async function uploadImage(
  file: File,
  folder: "films" | "about",
  progress: (percent: number) => void,
  cropX = 50,
  cropY = 50,
) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024) {
    throw new Error("Choose a JPEG, PNG, or WebP image under 8 MB.");
  }
  const image = await createImageBitmap(file);
  const ratio = folder === "films" ? 16 / 9 : 4 / 5;
  const sourceWidth = Math.min(image.width, image.height * ratio);
  const sourceHeight = sourceWidth / ratio;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.min(1600, Math.round(sourceWidth)));
  canvas.height = Math.max(1, Math.round(canvas.width / ratio));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    image.close();
    throw new Error("Image processing is unavailable in this browser.");
  }
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, (image.width - sourceWidth) * cropX / 100, (image.height - sourceHeight) * cropY / 100,
    sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);
  image.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.84));
  if (!blob || blob.type !== "image/webp") throw new Error("This image could not be converted to WebP.");
  const preview = document.createElement("canvas");
  preview.width = 32;
  preview.height = Math.round(32 / ratio);
  const sample = preview.getContext("2d");
  let hash = "";
  if (sample) {
    sample.drawImage(canvas, 0, 0, preview.width, preview.height);
    hash = encode(sample.getImageData(0, 0, preview.width, preview.height).data, preview.width, preview.height, 4, 3);
  }

  const response = await fetch("/api/admin/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ folder, contentType: blob.type, size: blob.size }),
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error ?? "Could not start the upload.");

  await new Promise<void>((resolve, reject) => {
    const upload = new XMLHttpRequest();
    upload.open("PUT", payload.uploadUrl);
    upload.timeout = 60000;
    upload.setRequestHeader("Content-Type", blob.type);
    upload.upload.onprogress = (event) => {
      if (event.lengthComputable) progress(Math.round(event.loaded / event.total * 100));
    };
    upload.onload = () => upload.status >= 200 && upload.status < 300 ? resolve() : reject(new Error("Storage rejected the upload. Try again."));
    upload.onerror = upload.ontimeout = () => reject(new Error("Upload interrupted. Try again."));
    upload.send(blob);
  });

  return hash ? `${payload.url}#blurhash=${encodeURIComponent(hash)}` : payload.url as string;
}
