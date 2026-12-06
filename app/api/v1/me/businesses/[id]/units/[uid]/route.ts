import { mine, own, ownError } from "@/lib/api";
import { removeUnit } from "@/lib/units";

export const DELETE = (_: Request, { params }: { params: Promise<{ id: string; uid: string }> }) => mine(async (u) => {
  const p = await params, r = await removeUnit(u, Number(p.id), Number(p.uid));
  return r.ok ? own({ ok: true }) : ownError(r.message, 404);
});
