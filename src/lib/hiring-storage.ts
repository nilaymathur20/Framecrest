import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import sharp from "sharp";
import { maxHiringFileSize } from "./hiring-shared";

function remote() {
  const { HIRING_S3_BUCKET, S3_BUCKET, S3_REGION, S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
  if (!HIRING_S3_BUCKET || HIRING_S3_BUCKET === S3_BUCKET || !S3_REGION || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) return null;
  return {
    bucket: HIRING_S3_BUCKET,
    client: new S3Client({ region: S3_REGION, endpoint: S3_ENDPOINT, forcePathStyle: Boolean(S3_ENDPOINT),
      credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY }, requestChecksumCalculation: "WHEN_REQUIRED" }),
  };
}

export function localPrivateUploads() {
  return process.env.NODE_ENV === "development" && Boolean(process.env.JWT_SECRET);
}

export function privateUploadAvailable() {
  return Boolean(remote() || localPrivateUploads());
}

function pathFor(key: string) {
  if (!localPrivateUploads() || !/^(?:pending\/[a-f0-9-]{36}|applications\/FC-(?:CREW|TEAM)-\d+\/[a-f0-9-]{36})$/.test(key)) throw Error("Private storage unavailable.");
  return join(process.cwd(), ".framecrest-applications", ...key.split("/"));
}

type StoredFile = { key: string; mime: string; size: number };
function signature(scope: string, expiry: number) {
  return createHmac("sha256", process.env.JWT_SECRET!).update(`hiring-file:${scope}:${expiry}`).digest("hex");
}

export function verifyLocalFile(scope: string, token: string | null, expires: string | null) {
  const until = Number(expires);
  return localPrivateUploads() && Number.isSafeInteger(until) && until > Date.now() &&
    Boolean(token && /^[a-f0-9]{64}$/.test(token) && timingSafeEqual(Buffer.from(token, "hex"), Buffer.from(signature(scope, until), "hex")));
}

function localLink(path: string, scope: string, seconds: number) {
  const expiry = Date.now() + seconds * 1000;
  return `${path}${path.includes("?") ? "&" : "?"}expires=${expiry}&token=${signature(scope, expiry)}`;
}

export async function signHiringPut(id: string, file: StoredFile) {
  const config = remote();
  if (config) return getSignedUrl(config.client, new PutObjectCommand({
    Bucket: config.bucket, Key: file.key, ContentType: file.mime, ContentLength: file.size,
  }), { expiresIn: 90, signableHeaders: new Set(["content-type", "content-length"]) });
  if (localPrivateUploads()) return localLink(`/api/applications/upload-url/${id}`, `put:${id}`, 90);
  throw Error("Private uploads are unavailable.");
}

export async function signHiringGet(applicationId: string, file: StoredFile & { id: string; filename: string }, download: boolean) {
  const config = remote();
  if (config) return getSignedUrl(config.client, new GetObjectCommand({
    Bucket: config.bucket, Key: file.key, ResponseContentType: file.mime,
    ResponseContentDisposition: hiringDisposition(file.filename, download), ResponseCacheControl: "private, no-store",
  }), { expiresIn: 180 });
  return localLink(`/api/admin/applications/${applicationId}/files/${file.id}?mode=content&download=${download ? 1 : 0}`, `get:${file.id}:${download}`, 180);
}

export function hiringDisposition(filename: string, download: boolean) {
  const safe = filename.replace(/[^a-z0-9._ -]/gi, "_").slice(0, 140) || "file";
  return `${download ? "attachment" : "inline"}; filename="${safe}"`;
}

export async function writeLocalHiringFile(key: string, content: Uint8Array) {
  const path = pathFor(key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content, { flag: "wx" });
}

export async function readHiringFile(file: StoredFile) {
  const config = remote();
  if (!config) {
    const bytes = await readFile(pathFor(file.key));
    if (bytes.length !== file.size) throw Error("The file size does not match the upload.");
    return bytes;
  }
  const response = await config.client.send(new GetObjectCommand({ Bucket: config.bucket, Key: file.key }));
  if (!response.Body || response.ContentLength !== file.size || file.size > maxHiringFileSize) throw Error("The file size does not match the upload.");
  return Buffer.from(await response.Body.transformToByteArray());
}

export async function hiringFileContent(file: StoredFile) {
  const input = await readHiringFile(file);
  if (file.mime === "application/pdf") {
    if (input.subarray(0, 5).toString("ascii") !== "%PDF-" || !/%%EOF\s*$/.test(input.subarray(-1024).toString("latin1"))) {
      throw Error("A PDF attachment could not be verified.");
    }
    return input;
  }
  const image = sharp(input, { limitInputPixels: 24_000_000 });
  const metadata = await image.metadata();
  const format = file.mime.slice(6);
  if (metadata.format !== format || !metadata.width || !metadata.height) throw Error("An image does not match its file type.");
  // Sharp discards image metadata by default. Re-encoding strips EXIF and other metadata.
  const bytes = await image.rotate().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
    .toFormat(format as "jpeg" | "png" | "webp").toBuffer();
  if (bytes.length > maxHiringFileSize) throw Error("A processed image exceeded the file size limit.");
  return bytes;
}

export async function storeHiringFile(key: string, mime: string, content: Buffer) {
  const config = remote();
  if (!config) return writeLocalHiringFile(key, content);
  await config.client.send(new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: content, ContentType: mime,
    CacheControl: "private, no-store" }));
}

export async function deleteHiringFile(key: string) {
  const config = remote();
  if (!config) return rm(pathFor(key), { force: true });
  await config.client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
}
