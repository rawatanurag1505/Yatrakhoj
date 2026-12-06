import { db } from "./db";

// Phase 3 groundwork: the booking status machine and "how many are free" maths. Nothing calls moveBooking from the UI yet.
export const NEXT: Record<string, string[]> = {
  requested: ["confirmed", "declined", "cancelled"],
  confirmed: ["completed", "cancelled"],
  declined: [], cancelled: [], completed: [],
};
export const HOLDS = ["requested", "confirmed"]; // statuses that occupy a unit
export const canMove = (from: string, to: string) => !!NEXT[from]?.includes(to);

// Conditional on the current status, so two people acting on the same booking can't both win. Returns false if it changed meanwhile.
export async function moveBooking(id: number, from: string, to: string) {
  if (!canMove(from, to)) return false;
  return (await db.booking.updateMany({ where: { id, status: from }, data: { status: to } })).count > 0;
}

// yyyy-mm-dd helpers; days are plain strings in IST, so there is no time zone maths
export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const todayIst = (now = Date.now()) => new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10);
// each night from `from` up to, not including, `to`
export function nights(from: string, to: string) {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t < Date.parse(`${to}T00:00:00Z`) && out.length <= 366; t += 86400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

// How many of this unit are free for every night of the stay (the lowest night wins). 0 if the dates are invalid.
export async function freeUnits(unitId: number, checkIn: string, checkOut: string) {
  const ns = isDay(checkIn) && isDay(checkOut) ? nights(checkIn, checkOut) : [];
  const unit = await db.unit.findUnique({ where: { id: unitId } });
  if (!unit || !ns.length || ns.length > 366) return 0;
  const [days, held] = await Promise.all([
    db.unitDay.findMany({ where: { unitId, day: { in: ns } } }),
    db.booking.findMany({ where: { unitId, status: { in: HOLDS }, checkIn: { lt: checkOut }, checkOut: { gt: checkIn } }, select: { checkIn: true, checkOut: true, units: true } }),
  ]);
  const cap = new Map(days.map((d) => [d.day, d.quantity]));
  return Math.max(0, Math.min(...ns.map((n) => (cap.get(n) ?? unit.quantity) - held.filter((h) => h.checkIn <= n && n < h.checkOut).reduce((s, h) => s + h.units, 0))));
}

// Owner closes (quantity 0) or reopens a date range for one unit. Past dates and ranges over a year are refused.
export async function setClosed(unitId: number, from: string, to: string, closed: boolean, now = Date.now()) {
  if (!isDay(from) || !isDay(to) || from < todayIst(now)) return false;
  const ds = nights(from, new Date(Date.parse(`${to}T00:00:00Z`) + 86400_000).toISOString().slice(0, 10)); // `to` is inclusive here
  if (!ds.length || ds.length > 366) return false;
  if (closed) await db.$transaction(ds.map((day) => db.unitDay.upsert({ where: { unitId_day: { unitId, day } }, update: { quantity: 0 }, create: { unitId, day, quantity: 0 } })));
  else await db.unitDay.deleteMany({ where: { unitId, day: { in: ds }, quantity: 0 } });
  return true;
}
