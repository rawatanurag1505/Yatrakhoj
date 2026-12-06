import { abs, mine, own, ownError } from "@/lib/api";
import { mediaOf } from "@/lib/media";
import { PHOTO_LIMIT, photoUrl } from "@/lib/photos";
import { posterUrl, videoUrl, embedUrl, VIDEO_LIMIT } from "@/lib/videos";

// Photos (first is the cover) and videos of a business, with what the plan allows. Videos you uploaded show their processing status.
export const GET = (_: Request, { params }: { params: Promise<{ id: string }> }) => mine(async (u) => {
  const b = await mediaOf(u, Number((await params).id));
  if (!b) return ownError("Not found.", 404);
  return own({ data: {
    photos: b.photos.map((p) => ({ id: p.id, url: abs(photoUrl(p.file)), thumbnail: abs(photoUrl(p.file, true)), alt: p.alt })), photoLimit: PHOTO_LIMIT[b.plan] ?? 0,
    videos: b.videos.map((v) => ({ id: v.id, title: v.title, kind: v.kind, status: v.status, url: v.kind !== "upload" ? embedUrl(v.kind, v.ref) : v.status === "ready" ? abs(videoUrl(v.ref)) : null, poster: v.kind === "upload" && v.status === "ready" ? abs(posterUrl(v.ref)) : null })), videoLimit: VIDEO_LIMIT[b.plan] ?? 0,
  } });
});
