import { mine, own, ownError } from "@/lib/api";
import { removeStaff } from "@/lib/staff";

export const DELETE = (_: Request, { params }: { params: Promise<{ id: string; userId: string }> }) => mine(async (u) => {
  const p = await params, r = await removeStaff(u, Number(p.id), Number(p.userId));
  return r.ok ? own({ ok: true }) : ownError(r.message, 404);
});
