import { mine, own, ownError } from "@/lib/api";
import { addPhotos } from "@/lib/media";

// multipart/form-data: one or more image files named photos, and an optional alt text. JPG, PNG or WebP, up to 10 MB each, 800 px or more on the long side.
export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => mine(async (u) => {
  const fd = await req.formData().catch(() => null);
  if (!fd) return ownError("Send multipart form data.", 400);
  const r = await addPhotos(u, Number((await params).id), fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0), String(fd.get("alt") ?? ""));
  return r.ok ? own({ ok: true, message: r.message }) : ownError(r.message, r.notFound ? 404 : 400);
});
