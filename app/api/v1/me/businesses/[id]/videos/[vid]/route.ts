import { mine, own, ownError } from "@/lib/api";
import { removeVideo } from "@/lib/media";

export const DELETE = (_: Request, { params }: { params: Promise<{ id: string; vid: string }> }) => mine(async (u) => {
  const p = await params, r = await removeVideo(u, Number(p.id), Number(p.vid));
  return r.ok ? own({ ok: true }) : ownError(r.message, 404);
});
