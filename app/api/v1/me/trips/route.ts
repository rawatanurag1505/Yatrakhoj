import { body, mine, own, ownError } from "@/lib/api";
import { myTrips, save } from "@/lib/trips";

export const GET = () => mine(async (u) => own({ data: (await myTrips(u.id)).map((t) => ({ id: t.id, name: t.name, createdAt: t.createdAt, items: t.items })) }));

// { tripId } adds to an existing trip, { name } starts a new one; kind is "business" or "destination", refId the listing's id
export const POST = (req: Request) => mine(async (u) => {
  const b = await body(req);
  if (!b) return ownError("Send a JSON body.", 400);
  const r = await save(u.id, { tripId: Number(b.tripId) || undefined, name: String(b.name ?? ""), kind: String(b.kind), refId: Number(b.refId) });
  return r.error ? ownError(r.error, 400) : own({ data: { id: r.trip!.id, name: r.trip!.name } });
});
