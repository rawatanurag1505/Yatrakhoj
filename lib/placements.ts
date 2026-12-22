import { cardInclude } from "@/components/BusinessCard";
import { db } from "./db";

// FEAT-05 slots and how many listings each shows at once
export const SLOTS = {
  home: { label: "Homepage strip", cap: 4 },
  destination: { label: "Destination page top", cap: 3 },
  category: { label: "Category page top", cap: 2 },
  search: { label: "Search results top", cap: 2 },
} as const;
export type Slot = keyof typeof SLOTS;

// FEAT-07: the order shifts by one every hour, so each listing in a full slot takes the first position in turn
export const rotate = <T,>(xs: T[], now = Date.now()) => {
  const k = xs.length ? Math.floor(now / 3600_000) % xs.length : 0;
  return [...xs.slice(k), ...xs.slice(0, k)];
};

// A slot's scope comes from the business itself: its own destination page, its own destination + category page
export const scopeOf = (slot: Slot, b: { destinationId: number; categoryId: number }) => ({
  destinationId: slot === "destination" || slot === "category" ? b.destinationId : null,
  categoryId: slot === "category" ? b.categoryId : null,
});

// FEAT-05/06: placements whose dates overlap this range in the same slot and scope; at the cap, a new one is refused
export const overlapping = (slot: Slot, scope: { destinationId: number | null; categoryId: number | null }, startsAt: Date, endsAt: Date) =>
  db.placement.count({ where: { slot, ...scope, startsAt: { lt: endsAt }, endsAt: { gt: startsAt } } });

// Live sponsored business ids for a slot, deduped, before the cap and rotation. Shared with `placed` and with pages that
// exclude sponsored listings before organic scoring (RANK-01).
async function liveIds(slot: Slot, where: { destinationId?: number; categoryId?: number; among?: number[] }, now: Date) {
  const rows = await db.placement.findMany({
    where: {
      slot, startsAt: { lte: now }, endsAt: { gte: now }, // ended placements simply stop matching (FEAT-06)
      ...(where.destinationId && { destinationId: where.destinationId }), ...(where.categoryId && { categoryId: where.categoryId }),
      business: { status: "approved", ...(where.among && { id: { in: where.among } }) },
    },
    select: { businessId: true }, orderBy: { id: "asc" },
  });
  const ids = rows.map((r) => r.businessId);
  // FEAT-08: the Premium plan includes the category-page slot; those listings rotate with the sold ones
  if (slot === "category" && where.destinationId && where.categoryId)
    ids.push(...(await db.business.findMany({ where: { status: "approved", plan: "premium", destinationId: where.destinationId, categoryId: where.categoryId }, select: { id: true }, orderBy: { id: "asc" } })).map((b) => b.id));
  return [...new Set(ids)];
}

// Every live sponsored listing in a slot, even those beyond the slot's cap, so none enters organic scoring.
export const placedIds = (slot: Slot, where: { destinationId?: number; categoryId?: number } = {}, now = new Date()) => liveIds(slot, where, now);

// Listings to show at the top of a page right now. `among` limits the search slot to listings that match the query.
export async function placed(slot: Slot, where: { destinationId?: number; categoryId?: number; among?: number[] } = {}, now = new Date()) {
  const ids = rotate(await liveIds(slot, where, now), now.getTime()).slice(0, SLOTS[slot].cap);
  const list = await db.business.findMany({ where: { id: { in: ids } }, include: cardInclude });
  return ids.map((id) => list.find((b) => b.id === id)!).filter(Boolean);
}
