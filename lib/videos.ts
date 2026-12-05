import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import ffmpeg from "ffmpeg-static";
import sharp from "sharp";
import { db } from "./db";
import { UPLOAD_DIR } from "./photos";

const run = promisify(execFile);
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // MEDIA-05
// ponytail: proposed limits, open question Q4 in the DRD; uploads and links share one count
export const VIDEO_LIMIT: Record<string, number> = { free: 1, starter: 2, growth: 5, business: 10, premium: 20 };

// MEDIA-04: keep only the id, so the embed src is always built from a fixed template
export function parseLink(raw: string): { kind: "youtube" | "instagram"; ref: string } | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^(www|m)\./, ""), seg = u.pathname.split("/").filter(Boolean);
  const yt = host === "youtu.be" ? seg[0] : host === "youtube.com" ? (seg[0] === "watch" ? u.searchParams.get("v") : ["shorts", "embed", "live"].includes(seg[0]) ? seg[1] : null) : null;
  if (yt && /^[\w-]{11}$/.test(yt)) return { kind: "youtube", ref: yt };
  if (host === "instagram.com" && ["p", "reel", "reels", "tv"].includes(seg[0]) && /^[\w-]{5,40}$/.test(seg[1] ?? "")) return { kind: "instagram", ref: seg[1] };
  return null;
}
export const embedUrl = (kind: string, ref: string) =>
  kind === "youtube" ? `https://www.youtube-nocookie.com/embed/${ref}?autoplay=1` : `https://www.instagram.com/p/${ref}/embed`;

// MP4 and iPhone MOV both carry "ftyp" at byte 4; ffmpeg exiting cleanly is the real check
export const looksLikeMp4 = (head: Buffer) => head.subarray(4, 8).toString("latin1") === "ftyp";

// 720p H.264 + AAC with the index up front (starts playing before it finishes downloading), no metadata (phone GPS),
// yuv420p so HDR/HEVC phone clips still play in Safari. -f mov stops ffmpeg probing for playlist/concat tricks.
export async function transcode(input: string, id: string) {
  const out = path.join(UPLOAD_DIR, `${id}.mp4`);
  await run(ffmpeg as string, ["-y", "-v", "error", "-protocol_whitelist", "file", "-f", "mov", "-i", input,
    "-map", "0:v:0", "-map", "0:a:0?", "-map_metadata", "-1", "-map_chapters", "-1",
    "-vf", "scale='if(gt(iw,ih),-2,min(720,iw))':'if(gt(iw,ih),min(720,ih),-2)'",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-profile:v", "main", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "96k", "-ac", "2", "-movflags", "+faststart", out], { timeout: 15 * 60_000 });
  const { stdout } = await run(ffmpeg as string, ["-v", "error", "-i", out, "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"], { encoding: "buffer", maxBuffer: 50 * 1024 * 1024 });
  await sharp(stdout).resize(1280, 720, { fit: "inside" }).webp({ quality: 75 }).toFile(path.join(UPLOAD_DIR, `${id}-poster.webp`));
}

// ponytail: in-process queue, one transcode at a time; a restart mid-job leaves the row "processing" (owner can delete it).
// Move to a worker + job table at deploy.
let queue = Promise.resolve();
export function processVideo(videoId: number, tmp: string) {
  const id = randomUUID();
  queue = queue.then(async () => {
    try {
      await transcode(tmp, id);
      await db.video.update({ where: { id: videoId }, data: { ref: id, status: "ready" } });
    } catch {
      await deleteVideoFiles(id);
      await db.video.update({ where: { id: videoId }, data: { status: "failed" } }).catch(() => {});
    } finally {
      await unlink(tmp).catch(() => {}); // originals are not kept
    }
  });
  return queue;
}

export const deleteVideoFiles = (ref: string) =>
  Promise.all([`${ref}.mp4`, `${ref}-poster.webp`].map((f) => unlink(path.join(UPLOAD_DIR, f)).catch(() => {})));
export const videoUrl = (ref: string) => `/media/${ref}.mp4`;
export const posterUrl = (ref: string) => `/media/${ref}-poster.webp`;

// "bytes=a-b" | "bytes=a-" | "bytes=-n" -> inclusive range; null = not satisfiable
export function parseRange(h: string, size: number): { start: number; end: number } | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(h.trim());
  if (!m || (!m[1] && !m[2])) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])), end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return start <= end && start < size ? { start, end } : null;
}
