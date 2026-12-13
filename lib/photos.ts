import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

// ponytail: local disk outside public/; move to S3 + CDN at deploy (MEDIA-02/11)
// MEDIA-11: the upload as received. Nothing serves this folder (private/ is git-ignored); it still holds EXIF, GPS included.
export const ORIGINAL_DIR = path.join(process.cwd(), "private", "originals");
export const UPLOAD_DIR = path.join(process.cwd(), "uploads");
export const MAX_BYTES = 10 * 1024 * 1024;
// ponytail: proposed limits, open question Q4 in the DRD
export const PHOTO_LIMIT: Record<string, number> = { free: 3, starter: 10, growth: 20, business: 30, premium: 50 };

// Decoding with sharp is the real file-type check (MEDIA-06): a renamed .exe fails here, whatever its extension.
// Output drops all metadata, so EXIF GPS never reaches the public file. Originals are kept privately.
export async function processPhoto(buf: Buffer, minSide = 800): Promise<string> {
  if (buf.length > MAX_BYTES) throw new Error("Photo must be 10 MB or smaller.");
  const meta = await sharp(buf).metadata().catch(() => null);
  if (!meta || !["jpeg", "png", "webp"].includes(meta.format ?? "")) throw new Error("Upload a JPG, PNG or WebP image.");
  if (Math.max(meta.width ?? 0, meta.height ?? 0) < minSide) throw new Error(`Photo must be at least ${minSide} px on the long side.`);

  const id = randomUUID();
  await Promise.all([mkdir(UPLOAD_DIR, { recursive: true }), mkdir(ORIGINAL_DIR, { recursive: true })]);
  await writeFile(path.join(ORIGINAL_DIR, `${id}.${meta.format}`), buf);
  const img = sharp(buf).rotate(); // apply EXIF orientation before it is stripped
  await img.clone().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(UPLOAD_DIR, `${id}.webp`));
  await img.clone().resize(480, 360, { fit: "cover" }).webp({ quality: 70 }).toFile(path.join(UPLOAD_DIR, `${id}-thumb.webp`));
  return id;
}

export const deletePhotoFiles = (file: string) =>
  Promise.all([path.join(UPLOAD_DIR, `${file}.webp`), path.join(UPLOAD_DIR, `${file}-thumb.webp`), ...["jpeg", "png", "webp"].map((x) => path.join(ORIGINAL_DIR, `${file}.${x}`))]
    .map((f) => unlink(f).catch(() => {})));

export const photoUrl = (file: string, thumb = false) => `/media/${file}${thumb ? "-thumb" : ""}.webp`;
