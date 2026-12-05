import { writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { db } from "@/lib/db";
import { currentUser, ownBusinesses } from "@/lib/session";
import { looksLikeMp4, MAX_VIDEO_BYTES, processVideo, VIDEO_LIMIT } from "@/lib/videos";

// MEDIA-05: a plain form post, not a server action, so the 100 MB body limit applies here only
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const back = (msg: string) => new Response(null, { status: 303, headers: { Location: `/dashboard/${id}?msg=${encodeURIComponent(msg)}#videos` } });
  // server actions check Origin themselves; a route handler has to (the session cookie is also SameSite=Lax)
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.headers.get("host")) return new Response("Forbidden", { status: 403 });
  const user = await currentUser();
  const b = user && await db.business.findFirst({ where: { id, ...ownBusinesses(user, "photos") }, include: { _count: { select: { videos: true } } } });
  if (!b) return new Response("Not found", { status: 404 });
  if (b._count.videos >= (VIDEO_LIMIT[b.plan] ?? 0)) return back(`Your ${b.plan} plan allows ${VIDEO_LIMIT[b.plan] ?? 0} video(s). Upgrade to add more.`);
  if (Number(req.headers.get("content-length")) > MAX_VIDEO_BYTES + 1024 * 1024) return back("Video must be 100 MB or smaller.");

  const fd = await req.formData(), f = fd.get("video");
  if (!(f instanceof File) || !f.size) return back("Choose a video file.");
  if (f.size > MAX_VIDEO_BYTES) return back("Video must be 100 MB or smaller.");
  const buf = Buffer.from(await f.arrayBuffer());
  if (!looksLikeMp4(buf)) return back("Upload an MP4 (or iPhone MOV) video.");
  const tmp = path.join(tmpdir(), `yk-${randomUUID()}`);
  await writeFile(tmp, buf);
  const title = String(fd.get("title") ?? "").trim().slice(0, 150) || `${b.name} video`;
  const v = await db.video.create({ data: { businessId: id, kind: "upload", ref: "", title, status: "processing" } });
  void processVideo(v.id, tmp);
  return back("Video uploaded. It will appear on your page once it has been processed, usually within a few minutes.");
}
