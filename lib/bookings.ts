import { db } from "./db";
import { istDay } from "./ist";

// Days a unit can be closed (Phase 3 groundwork for online booking: a booking table and the free-units maths come with the flow itself).
// yyyy-mm-dd helpers; days are plain strings in IST, so there is no time zone maths
export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const todayIst = (now = Date.now()) => istDay(now);
// each night from `from` up to, not including, `to`
export function nights(from: string, to: string) {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t < Date.parse(`${to}T00:00:00Z`) && out.length <= 366; t += 86400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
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
