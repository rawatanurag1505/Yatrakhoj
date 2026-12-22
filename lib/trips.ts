// TRV-07: named trip collections of saved businesses and destinations. Every function takes the signed-in user's id and
// only ever touches that user's trips, so a guessed id from someone else changes nothing.
import { db } from "./db";

export const MAX_TRIPS = 20, MAX_ITEMS = 100, MAX_NAME = 60;
export type Kind = "business" | "destination";

const clean = (n: string) => n.replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
const own = (userId: number, id: number) => db.trip.findFirst({ where: { id, userId } });

// Saves into an existing trip, or creates one when no tripId is given. Saving the same thing twice is fine.
export async function save(userId: number, o: { tripId?: number; name?: string; kind: string; refId: number }) {
  if (o.kind !== "business" && o.kind !== "destination") return { error: "Can't save that." } as const;
  const there = o.kind === "business" ? await db.business.count({ where: { id: o.refId, status: "approved" } }) : await db.destination.count({ where: { id: o.refId, published: true } });
  if (!there) return { error: "That listing isn't available." } as const;
  let trip = o.tripId ? await own(userId, o.tripId) : null;
  if (o.tripId && !trip) return { error: "Trip not found." } as const;
  if (!trip) {
    const name = clean(o.name ?? "");
    if (!name) return { error: "Give the trip a name, e.g. Chopta - Dec 2026." } as const;
    if ((await db.trip.count({ where: { userId } })) >= MAX_TRIPS) return { error: `You can have up to ${MAX_TRIPS} trips.` } as const;
    trip = await db.trip.create({ data: { userId, name } });
  }
  if ((await db.tripItem.count({ where: { tripId: trip.id } })) >= MAX_ITEMS) return { error: `A trip holds up to ${MAX_ITEMS} places.` } as const;
  const key = { tripId_kind_refId: { tripId: trip.id, kind: o.kind, refId: o.refId } };
  const already = await db.tripItem.findUnique({ where: key, select: { id: true } });
  await db.tripItem.upsert({ where: key, update: {}, create: { tripId: trip.id, kind: o.kind, refId: o.refId } });
  return { trip, added: !already } as const;
}

// TRV-03: the heart keeps listings in one list called "Saved"; tapping again takes it out of every list
export const SAVED = "Saved";
export const savedIds = async (userId: number) => new Set((await db.tripItem.findMany({ where: { kind: "business", trip: { userId } }, select: { refId: true } })).map((i) => i.refId));
export async function toggleSaved(userId: number, businessId: number) {
  if ((await db.tripItem.deleteMany({ where: { kind: "business", refId: businessId, trip: { userId } } })).count) return false;
  const list = await db.trip.findFirst({ where: { userId, name: SAVED } });
  return !("error" in (await save(userId, { tripId: list?.id, name: SAVED, kind: "business", refId: businessId })));
}

export async function rename(userId: number, tripId: number, name: string) {
  const n = clean(name);
  if (!n) return { error: "A trip needs a name." } as const;
  return (await db.trip.updateMany({ where: { id: tripId, userId }, data: { name: n } })).count ? { ok: true } as const : { error: "Trip not found." } as const;
}
export const remove = (userId: number, tripId: number) => db.trip.deleteMany({ where: { id: tripId, userId } });
export const removeItem = (userId: number, tripId: number, itemId: number) => db.tripItem.deleteMany({ where: { id: itemId, tripId, trip: { userId } } });

// The user's trips with each item resolved to a name and link; unapproved or deleted listings come back as unavailable
export async function myTrips(userId: number) {
  const trips = await db.trip.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, include: { items: { orderBy: { id: "asc" } } } });
  const ids = (k: Kind) => [...new Set(trips.flatMap((t) => t.items.filter((i) => i.kind === k).map((i) => i.refId)))];
  const [bs, ds] = await Promise.all([
    db.business.findMany({ where: { id: { in: ids("business") }, status: "approved" }, select: { id: true, slug: true, name: true, nameHi: true, destination: { select: { name: true } }, category: { select: { slug: true, name: true, nameHi: true } } } }),
    db.destination.findMany({ where: { id: { in: ids("destination") } }, select: { id: true, slug: true, name: true, nameHi: true } }),
  ]);
  return trips.map((t) => ({ ...t, items: t.items.map((i) => {
    const b = i.kind === "business" ? bs.find((x) => x.id === i.refId) : undefined, d = i.kind === "destination" ? ds.find((x) => x.id === i.refId) : undefined;
    const entry = b ? { name: b.name, nameHi: b.nameHi, href: `/business/${b.slug}`, where: b.destination.name } : d ? { name: d.name, nameHi: d.nameHi, href: `/${d.slug}`, where: null } : null;
    return { id: i.id, kind: i.kind as Kind, entry, category: b?.category ?? null };
  }) }));
}
