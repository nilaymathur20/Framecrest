import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const localImagePrefix = "/studio-images/";

function imagePath(folder: string, name: string) {
  if (!localImagesEnabled() || !/^(films|about)$/.test(folder) || !/^[0-9a-f-]{36}\.webp$/.test(name)) return null;
  return join(process.cwd(), ".framecrest-images", folder, name);
}

export function localImagesEnabled() {
  return process.env.NODE_ENV === "development" && Boolean(process.env.JWT_SECRET);
}

function signature(folder: string, name: string, size: number, expires: number) {
  return createHmac("sha256", process.env.JWT_SECRET!).update(`local-image:${folder}/${name}:${size}:${expires}`).digest("hex");
}

export function localImageUpload(origin: string, folder: string, size: number) {
  if (!localImagesEnabled()) return null;
  const name = randomUUID() + ".webp";
  const url = new URL(localImagePrefix + folder + "/" + name, origin);
  const uploadUrl = new URL(url);
  const expires = Date.now() + 60000;
  uploadUrl.search = new URLSearchParams({
    expires: String(expires), size: String(size), signature: signature(folder, name, size, expires),
  }).toString();
  return { uploadUrl: uploadUrl.href, url: url.href };
}

export async function putLocalImage(request: Request, folder: string, name: string) {
  const path = imagePath(folder, name);
  if (!path) return 404;
  const query = new URL(request.url).searchParams;
  const expires = Number(query.get("expires"));
  const size = Number(query.get("size"));
  const token = query.get("signature") ?? "";

  if (!Number.isSafeInteger(expires) || expires < Date.now() ||
    !Number.isInteger(size) || size < 12 || size > 8 * 1024 * 1024 || !/^[a-f0-9]{64}$/.test(token) ||
    !timingSafeEqual(Buffer.from(token, "hex"), Buffer.from(signature(folder, name, size, expires), "hex"))) return 403;
  if (request.headers.get("content-type") !== "image/webp") return 415;
  if (Number(request.headers.get("content-length")) !== size) return 400;

  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length !== size || bytes.toString("ascii", 0, 4) !== "RIFF" ||
    bytes.readUInt32LE(4) + 8 !== size || bytes.toString("ascii", 8, 12) !== "WEBP") return 400;

  await mkdir(join(process.cwd(), ".framecrest-images", folder), { recursive: true });
  try {
    await writeFile(path, bytes, { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return 409;
    throw error;
  }
  return 201;
}

export async function readLocalImage(folder: string, name: string) {
  const path = imagePath(folder, name);
  if (!path) return null;
  try {
    return new Uint8Array(await readFile(path));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function removeLocalImage(url: string, inUse: (url: string) => Promise<boolean>) {
  const parsed = new URL(url);
  const [folder, name, extra] = parsed.pathname.slice(localImagePrefix.length).split("/");
  const path = imagePath(folder, name);
  if (extra !== undefined || !path || await inUse(url)) return;
  await rm(path, { force: true });
}
