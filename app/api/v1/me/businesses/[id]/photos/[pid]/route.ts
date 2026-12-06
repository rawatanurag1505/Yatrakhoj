import { mine, own, ownError } from "@/lib/api";
import { removePhoto } from "@/lib/media";

export const DELETE = (_: Request, { params }: { params: Promise<{ id: string; pid: string }> }) => mine(async (u) => {
  const p = await params, r = await removePhoto(u, Number(p.id), Number(p.pid));
  return r.ok ? own({ ok: true }) : ownError(r.message, 404);
});
