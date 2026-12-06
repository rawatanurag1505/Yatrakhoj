import { body, mine, own, ownError } from "@/lib/api";
import { remove, rename } from "@/lib/trips";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = (req: Request, { params }: Ctx) => mine(async (u) => {
  const r = await rename(u.id, Number((await params).id), String((await body(req))?.name ?? ""));
  return r.error ? ownError(r.error, r.error === "Trip not found." ? 404 : 400) : own({ ok: true });
});

export const DELETE = (_: Request, { params }: Ctx) => mine(async (u) => {
  const r = await remove(u.id, Number((await params).id));
  return r.count ? own({ ok: true }) : ownError("Trip not found.", 404);
});
