import type { User } from "@prisma/client";
import { audit } from "./admin";
import { db } from "./db";
import { deletePhotoFiles, PHOTO_LIMIT, processPhoto } from "./photos";
import { ownBusinesses } from "./session";
import { deleteVideoFiles, looksLikeMp4, MAX_VIDEO_BYTES, parseLink, saveIncoming, VIDEO_LIMIT } from "./videos";

// Photos and videos of one business, for the dashboard and the app API. Every function loads the business through ownBusinesses(user, "photos"),
// so a forged id can't touch someone else's media (RBAC-04). Result: ok, the message to show, and notFound when the business isn't theirs.
export type Result = { ok: boolean; message: string; notFound?: boolean; id?: number };
const NOT_FOUND: Result = { ok: false, message: "Not found.", notFound: true };
const fail = (message: string): Result => ({ ok: false, message });

export const mediaOf = (user: User, id: number) =>
  db.business.findFirst({ where: { id, ...ownBusinesses(user, "photos") }, include: { photos: { orderBy: { position: "asc" } }, videos: { orderBy: { createdAt: "asc" } }, category: true, destination: true } });

export async function addPhotos(user: User, id: number, files: File[], alt = "") {
  const b = await mediaOf(user, id);
  if (!b) return NOT_FOUND;
  if (!files.length) return fail("Choose a photo.");
  const room = (PHOTO_LIMIT[b.plan] ?? 0) - b.photos.length; // MEDIA-03
  if (files.length > room) return fail(`Your ${b.plan} plan allows ${PHOTO_LIMIT[b.plan]} photos. Upgrade to add more.`);
  const text = alt.trim().slice(0, 150) || `${b.name}, ${b.category.name} in ${b.destination.name}`; // MEDIA-10 default alt
  let position = b.photos.length;
  for (const f of files) {
    try { await db.photo.create({ data: { businessId: id, file: await processPhoto(Buffer.from(await f.arrayBuffer())), alt: text, position: position++ } }); }
    catch (e) { return fail(`${f.name}: ${(e as Error).message}`); }
  }
  return { ok: true, message: `${files.length} photo(s) uploaded.` } as Result;
}

export async function makeCover(user: User, id: number, pid: number) {
  const b = await mediaOf(user, id);
  if (!b) return NOT_FOUND;
  const order = [pid, ...b.photos.map((p) => p.id).filter((x) => x !== pid)];
  if (order.length !== b.photos.length) return NOT_FOUND; // pid isn't one of this business's photos
  await db.$transaction(order.map((x, i) => db.photo.update({ where: { id: x }, data: { position: i } })));
  return { ok: true, message: "Cover photo changed." } as Result;
}

// MEDIA-09: admins reach this through the same dashboard, since ownBusinesses() lets them see every business
export async function removePhoto(user: User, id: number, pid: number) {
  const b = await mediaOf(user, id), p = b?.photos.find((x) => x.id === pid);
  if (!b || !p) return NOT_FOUND;
  await db.photo.delete({ where: { id: p.id } });
  if (user.isAdmin && b.ownerId !== user.id) await audit(user.id, "photo.delete", `business:${id}`, `photo:${p.id}`);
  await deletePhotoFiles(p.file);
  return { ok: true, message: "Photo deleted." } as Result;
}

const room = (plan: string, n: number) => (VIDEO_LIMIT[plan] ?? 0) - n;

// MEDIA-04
export async function addVideoLink(user: User, id: number, url: string, title = "") {
  const b = await mediaOf(user, id);
  if (!b) return NOT_FOUND;
  if (room(b.plan, b.videos.length) <= 0) return fail(`Your ${b.plan} plan allows ${VIDEO_LIMIT[b.plan] ?? 0} video(s). Upgrade to add more.`);
  const link = parseLink(url);
  if (!link) return fail("Paste a YouTube video or Instagram post/reel link.");
  await db.video.create({ data: { businessId: id, ...link, title: title.trim().slice(0, 150) || `${b.name} video` } });
  return { ok: true, message: "Video added." } as Result;
}

// MEDIA-05: saved as queued; scripts/video-worker.ts converts it
export async function addVideoFile(user: User, id: number, f: File, title = "") {
  const b = await mediaOf(user, id);
  if (!b) return NOT_FOUND;
  if (room(b.plan, b.videos.length) <= 0) return fail(`Your ${b.plan} plan allows ${VIDEO_LIMIT[b.plan] ?? 0} video(s). Upgrade to add more.`);
  if (!f.size) return fail("Choose a video file.");
  if (f.size > MAX_VIDEO_BYTES) return fail("Video must be 100 MB or smaller.");
  const buf = Buffer.from(await f.arrayBuffer());
  if (!looksLikeMp4(buf)) return fail("Upload an MP4 (or iPhone MOV) video.");
  const ref = await saveIncoming(buf);
  await db.video.create({ data: { businessId: id, kind: "upload", ref, title: title.trim().slice(0, 150) || `${b.name} video`, status: "queued" } });
  return { ok: true, message: "Video uploaded. It will appear on your page once it has been processed, usually within a few minutes." } as Result;
}

// works in any state, so a video stuck in processing after a restart can still be removed
export async function removeVideo(user: User, id: number, vid: number) {
  const b = await mediaOf(user, id), v = b?.videos.find((x) => x.id === vid);
  if (!b || !v) return NOT_FOUND;
  await db.video.delete({ where: { id: v.id } });
  if (user.isAdmin && b.ownerId !== user.id) await audit(user.id, "video.delete", `business:${id}`, `video:${v.id}`);
  if (v.kind === "upload" && v.ref) await deleteVideoFiles(v.ref); // the queued original or the converted files; a job mid-conversion notices and cleans up
  return { ok: true, message: "Video deleted." } as Result;
}
