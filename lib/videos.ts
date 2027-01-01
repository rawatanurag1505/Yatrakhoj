import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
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

// The Video table is the queue: the upload route saves the original to uploads/incoming and adds a "queued" row;
// scripts/video-worker.ts (its own process, so the web server never runs ffmpeg) claims one at a time.
export const INCOMING = path.join(UPLOAD_DIR, "incoming");
export const STALE_MS = 20 * 60_000; // longer than transcode's 15-minute timeout, so a live job is never taken twice
export const MAX_ATTEMPTS = 3;

export async function saveIncoming(buf: Buffer) {
  const id = randomUUID();
  await mkdir(INCOMING, { recursive: true });
  await writeFile(path.join(INCOMING, id), buf);
  return id;
}

// Oldest queued job, or one whose worker died mid-job. The claim is a conditional update, so two workers can't both win it.
export async function claimNext(now = new Date()) {
  const v = await db.video.findFirst({
    where: { kind: "upload", OR: [{ status: "queued" }, { status: "processing", OR: [{ claimedAt: null }, { claimedAt: { lt: new Date(now.getTime() - STALE_MS) } }] }] },
    orderBy: { createdAt: "asc" },
  });
  if (!v) return null;
  const won = await db.video.updateMany({ where: { id: v.id, status: v.status, claimedAt: v.claimedAt }, data: { status: "processing", claimedAt: now, attempts: { increment: 1 } } });
  return won.count ? { ...v, attempts: v.attempts + 1 } : null;
}

// One job. Retried up to MAX_ATTEMPTS (a crash or timeout may be passing); then failed, and the original is dropped.
export async function runJob(v: { id: number; ref: string; attempts: number }) {
  const input = path.join(INCOMING, v.ref), out = randomUUID();
  try {
    await transcode(input, out);
  } catch (e) {
    await deleteVideoFiles(out);
    const last = v.attempts >= MAX_ATTEMPTS;
    await db.video.updateMany({ where: { id: v.id, status: "processing" }, data: last ? { status: "failed" } : { status: "queued", claimedAt: null } });
    if (last) await unlink(input).catch(() => {});
    return `failed${last ? "" : ", will retry"}: ${(e as Error).message.split("\n")[0]}`;
  }
  // deleted by the owner while converting: keep nothing
  const done = await db.video.updateMany({ where: { id: v.id, status: "processing" }, data: { ref: out, status: "ready" } });
  if (!done.count) await deleteVideoFiles(out);
  await unlink(input).catch(() => {}); // originals are not kept
  return done.count ? "ready" : "deleted meanwhile";
}

// covers both states: the queued original and the converted files
export const deleteVideoFiles = (ref: string) =>
  Promise.all([path.join(UPLOAD_DIR, `${ref}.mp4`), path.join(UPLOAD_DIR, `${ref}-poster.webp`), path.join(INCOMING, ref)].map((f) => unlink(f).catch(() => {})));
export const videoUrl = (ref: string) => `/media/${ref}.mp4`;
export const posterUrl = (ref: string) => `/media/${ref}-poster.webp`;

// "bytes=a-b" | "bytes=a-" | "bytes=-n" -> inclusive range; null = not satisfiable
export function parseRange(h: string, size: number): { start: number; end: number } | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(h.trim());
  if (!m || (!m[1] && !m[2])) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])), end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return start <= end && start < size ? { start, end } : null;
}

// Reads an upload, stopping at `max` bytes. A chunked body declares no length, so the bytes are counted as they arrive.
export async function cappedForm(req: Request, max: number): Promise<FormData | null> {
  let seen = 0;
  const body = req.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({ transform(chunk, c) { if ((seen += chunk.byteLength) > max) c.error(new Error("too big")); else c.enqueue(chunk); } }));
  try { return await new Response(body, { headers: { "content-type": req.headers.get("content-type") ?? "" } }).formData(); } catch { return null; }
}
