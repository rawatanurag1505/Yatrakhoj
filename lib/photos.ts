import { randomUUID } from "node:crypto";
import { mkdir, unlink } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

// ponytail: local disk outside public/; move to S3 + CDN at deploy (MEDIA-02/11)
export const UPLOAD_DIR = path.join(process.cwd(), "uploads");
export const MAX_BYTES = 10 * 1024 * 1024;
// ponytail: proposed limits, open question Q4 in the DRD
export const PHOTO_LIMIT: Record<string, number> = { free: 3, starter: 10, growth: 20, business: 30, premium: 50 };

// Decoding with sharp is the real file-type check (MEDIA-06): a renamed .exe fails here, whatever its extension.
// Output drops all metadata, so EXIF GPS never reaches the public file. Originals are not kept.
export async function processPhoto(buf: Buffer, minSide = 800): Promise<string> {
  if (buf.length > MAX_BYTES) throw new Error("Photo must be 10 MB or smaller.");
  const meta = await sharp(buf).metadata().catch(() => null);
  if (!meta || !["jpeg", "png", "webp"].includes(meta.format ?? "")) throw new Error("Upload a JPG, PNG or WebP image.");
  if (Math.max(meta.width ?? 0, meta.height ?? 0) < minSide) throw new Error(`Photo must be at least ${minSide} px on the long side.`);

  const id = randomUUID();
  await mkdir(UPLOAD_DIR, { recursive: true });
  const img = sharp(buf).rotate(); // apply EXIF orientation before it is stripped
  await img.clone().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(UPLOAD_DIR, `${id}.webp`));
  await img.clone().resize(480, 360, { fit: "cover" }).webp({ quality: 70 }).toFile(path.join(UPLOAD_DIR, `${id}-thumb.webp`));
  return id;
}

export const deletePhotoFiles = (file: string) =>
  Promise.all([`${file}.webp`, `${file}-thumb.webp`].map((f) => unlink(path.join(UPLOAD_DIR, f)).catch(() => {})));

export const photoUrl = (file: string, thumb = false) => `/media/${file}${thumb ? "-thumb" : ""}.webp`;
