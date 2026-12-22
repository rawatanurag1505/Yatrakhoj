// DASH-06 / PROF-07: a business-wide closure, on top of the weekly hours. Months are India-time calendar months.
import { DAYS, parseHours } from "./hours";
import { istDay } from "./ist";

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthsFrom = (all: string[]) => [...new Set(all.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 12))].sort((a, b) => a - b).join(",");
export function closure(b: { closedMonths: string; tempClosed: boolean }, now = new Date()): "Temporarily closed" | "Closed for the season" | null {
  if (b.tempClosed) return "Temporarily closed";
  return b.closedMonths.split(",").includes(String(Number(istDay(now).slice(5, 7)))) ? "Closed for the season" : null;
}

// SRCH: what we know about a listing over a traveller's days (yyyy-mm-dd). There are no bookings yet, so this is only what
// the owner marked: temporary and seasonal closures, closed room or vehicle dates, and weekly hours. Never call it "available".
export type TripStatus = "open" | "part" | "closed" | "unknown";
export const TRIP_SCORE: Record<TripStatus, number> = { closed: 0, part: 40, unknown: 70, open: 100 };
export function tripStatus(b: { closedMonths?: string | null; tempClosed?: boolean | null; hours?: string | null; units?: { days: { day: string }[] }[] }, days: string[]): TripStatus {
  if (b.tempClosed) return "closed";
  const months = (b.closedMonths ?? "").split(",");
  const inSeason = days.filter((d) => !months.includes(String(Number(d.slice(5, 7)))));
  // the room or vehicle type with the most days not marked closed; the season alone when none are listed
  // ponytail: one type has to cover the trip, so a traveller switching rooms halfway still reads as "part"
  const best = b.units?.length ? Math.max(...b.units.map((u) => { const shut = new Set(u.days.map((x) => x.day)); return inSeason.filter((d) => !shut.has(d)).length; })) : inSeason.length;
  if (!best) return "closed";
  if (best < days.length) return "part";
  const h = parseHours(b.hours ?? "");
  if (!h || !Object.keys(h).length) return "unknown";
  return days.some((d) => h[DAYS[(new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7]]) ? "open" : "closed";
}
