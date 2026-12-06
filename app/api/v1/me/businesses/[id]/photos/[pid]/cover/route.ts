import { mine, own, ownError } from "@/lib/api";
import { makeCover } from "@/lib/media";

// Makes this photo the cover (shown first on the listing)
export const POST = (_: Request, { params }: { params: Promise<{ id: string; pid: string }> }) => mine(async (u) => {
  const p = await params, r = await makeCover(u, Number(p.id), Number(p.pid));
  return r.ok ? own({ ok: true }) : ownError(r.message, 404);
});
