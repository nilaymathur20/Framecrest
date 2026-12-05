import { localImagePrefix, localImagesEnabled, removeLocalImage } from "./local-images";
import { randomUUID } from "node:crypto";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

function storage() {
  const { S3_BUCKET, S3_REGION, S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_PUBLIC_BASE_URL } = process.env;
  if (!S3_BUCKET || !S3_REGION || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY || !S3_PUBLIC_BASE_URL) return null;
  return {
    bucket: S3_BUCKET,
    base: S3_PUBLIC_BASE_URL.replace(/\/+$/, ""),
    client: new S3Client({
      region: S3_REGION,
      endpoint: S3_ENDPOINT,
      forcePathStyle: Boolean(S3_ENDPOINT),
      credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY },
      requestChecksumCalculation: "WHEN_REQUIRED",
    }),
  };
}

export async function signImageUpload(folder: "films" | "about", size: number) {
  const config = storage();
  if (!config) return null;
  const key = `${folder}/${randomUUID()}.webp`;
  const command = new PutObjectCommand({
    Bucket: config.bucket, Key: key, ContentType: "image/webp", ContentLength: size,
  });
  const uploadUrl = await getSignedUrl(config.client, command, {
    expiresIn: 60,
    signableHeaders: new Set(["content-type", "content-length"]),
  });
  return { uploadUrl, url: `${config.base}/${key}` };
}

export async function cleanImage(url: string | null | undefined, inUse: (url: string) => Promise<boolean>) {
  if (!url) return;
  const canonical = url.split("#", 1)[0];
  if (localImagesEnabled() && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(canonical) && new URL(canonical).pathname.startsWith(localImagePrefix)) {
    await removeLocalImage(canonical, inUse);
    return;
  }
  const config = storage();
  if (!config || !url.startsWith(config.base + "/")) return;
  const key = canonical.slice(config.base.length + 1);
  if (!/^(films|about)\/[\da-f-]{36}\.webp$/.test(key) || await inUse(canonical)) return;
  await config.client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
}
