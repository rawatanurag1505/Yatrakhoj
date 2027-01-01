import { addVideoFile, mediaOf } from "@/lib/media";
import { cappedForm, MAX_VIDEO_BYTES } from "@/lib/videos";
import { currentUser } from "@/lib/session";

// MEDIA-05: a plain form post, not a server action, so the 100 MB body limit applies here only
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const back = (msg: string) => new Response(null, { status: 303, headers: { Location: `/dashboard/${id}?s=media&msg=${encodeURIComponent(msg)}#videos` } });
  // server actions check Origin themselves; a route handler has to (the session cookie is also SameSite=Lax)
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.headers.get("host")) return new Response("Forbidden", { status: 403 });
  const user = await currentUser();
  if (!user) return new Response("Not found", { status: 404 });
  if (!(await mediaOf(user, id))) return new Response("Not found", { status: 404 }); // before a byte of the body is read
  const max = MAX_VIDEO_BYTES + 1024 * 1024, tooBig = "Video must be 100 MB or smaller.";
  if (Number(req.headers.get("content-length")) > max) return back(tooBig);
  // ponytail: the body is held in memory, and read before the plan limit is checked
  const fd = await cappedForm(req, max);
  if (!fd) return back("The upload didn't arrive whole. Videos can be up to 100 MB.");
  const f = fd.get("video");
  const r = await addVideoFile(user, id, f instanceof File ? f : new File([], ""), String(fd.get("title") ?? ""));
  return r.notFound ? new Response("Not found", { status: 404 }) : back(r.message);
}
