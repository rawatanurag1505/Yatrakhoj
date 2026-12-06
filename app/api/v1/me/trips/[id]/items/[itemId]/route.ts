import { mine, own, ownError } from "@/lib/api";
import { removeItem } from "@/lib/trips";

export const DELETE = (_: Request, { params }: { params: Promise<{ id: string; itemId: string }> }) => mine(async (u) => {
  const p = await params;
  return (await removeItem(u.id, Number(p.id), Number(p.itemId))).count ? own({ ok: true }) : ownError("Not found.", 404);
});
