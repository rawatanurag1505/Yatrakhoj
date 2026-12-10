import type { User } from "@prisma/client";
import { db } from "./db";
import { setClosed, todayIst } from "./bookings";
import type { Result } from "./media";
import { ownBusinesses } from "./session";

// What a business rents out (rooms, vehicles) and the dates it has closed (Phase 3 groundwork), for the dashboard and the app API.
// Owner or admin only, like the other business-level settings; food businesses have nothing to rent. Money is stored in paise.
const NOT_FOUND: Result = { ok: false, message: "Not found.", notFound: true };
const fail = (message: string): Result => ({ ok: false, message });
export const MAX_UNITS = 30;

const mine = async (user: User, bid: number) => {
  const b = await db.business.findFirst({ where: { id: bid, ...ownBusinesses(user) }, include: { category: true } });
  return b && b.category.groupName !== "Food" ? b : null;
};

export async function listUnits(user: User, bid: number, closedFrom = todayIst(), closedTake = 400) {
  if (!(await mine(user, bid))) return null;
  return db.unit.findMany({ where: { businessId: bid }, orderBy: { id: "asc" }, include: { days: { where: { quantity: 0, day: { gte: closedFrom } }, orderBy: { day: "asc" }, take: closedTake } } });
}

export async function addUnit(user: User, bid: number, o: { name: string; capacity: number; quantity: number; rupees: number; bed?: string; size?: number; features?: string }) {
  if (!(await mine(user, bid))) return NOT_FOUND;
  const name = o.name.trim().slice(0, 60), { capacity, quantity, rupees } = o;
  if (!name || ![capacity, quantity, rupees].every(Number.isInteger) || capacity < 1 || capacity > 50 || quantity < 1 || quantity > 500 || rupees < 1 || rupees > 1_000_000)
    return fail("Enter a name, whole numbers for guests and how many you have, and a price in rupees.");
  const size = o.size || null, bed = o.bed?.trim().slice(0, 40) || null, features = (o.features ?? "").split(",").map((x) => x.trim().slice(0, 24)).filter(Boolean).slice(0, 4).join(",");
  if (size !== null && (!Number.isInteger(size) || size < 1 || size > 5000)) return fail("Room size is a whole number of square feet.");
  if ((await db.unit.count({ where: { businessId: bid } })) >= MAX_UNITS) return fail(`You can list up to ${MAX_UNITS} types.`);
  const u = await db.unit.create({ data: { businessId: bid, name, capacity, quantity, pricePaise: rupees * 100, bedType: bed, sizeSqft: size, features } });
  return { ok: true, message: "Added.", id: u.id } as Result;
}

export async function removeUnit(user: User, bid: number, id: number) {
  if (!(await mine(user, bid)) || !(await db.unit.findFirst({ where: { id, businessId: bid } }))) return NOT_FOUND;
  await db.unit.delete({ where: { id } });
  return { ok: true, message: "Removed." } as Result;
}

// Closes (or reopens) every night from `from` to `to` inclusive; `to` defaults to `from`
export async function closeDates(user: User, bid: number, id: number, from: string, to: string, open: boolean) {
  if (!(await mine(user, bid)) || !(await db.unit.findFirst({ where: { id, businessId: bid } }))) return NOT_FOUND;
  return (await setClosed(id, from, to || from, !open)) ? { ok: true, message: open ? "Dates reopened." : "Dates closed." } as Result : fail("Pick dates from today on, up to a year.");
}
