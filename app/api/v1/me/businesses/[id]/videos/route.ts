import { body, mine, own, ownError } from "@/lib/api";
import { addVideoFile, addVideoLink } from "@/lib/media";
import { MAX_VIDEO_BYTES } from "@/lib/videos";

// Either JSON {"url": "<YouTube or Instagram link>", "title": "..."}, or multipart/form-data with an MP4 or iPhone video named video (up to 100 MB)
// and an optional title. Uploads are converted in the background: they show as queued, then ready (or failed) in the media list.
export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => mine(async (u) => {
  const id = Number((await params).id);
  let r;
  if (req.headers.get("content-type")?.includes("multipart/form-data")) {
    if (Number(req.headers.get("content-length")) > MAX_VIDEO_BYTES + 1024 * 1024) return ownError("Video must be 100 MB or smaller.", 413);
    const fd = await req.formData().catch(() => null), f = fd?.get("video");
    if (!fd || !(f instanceof File)) return ownError("Send the video as a file named video.", 400);
    r = await addVideoFile(u, id, f, String(fd.get("title") ?? ""));
  } else {
    const b = await body(req);
    if (!b || typeof b.url !== "string") return ownError("Send {\"url\": \"...\"} or a video file.", 400);
    r = await addVideoLink(u, id, b.url, String(b.title ?? ""));
  }
  return r.ok ? own({ ok: true, message: r.message }) : ownError(r.message, r.notFound ? 404 : 400);
});
