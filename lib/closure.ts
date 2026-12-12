// DASH-06 / PROF-07: a business-wide closure, on top of the weekly hours. Months are India-time calendar months.
import { istDay } from "./ist";

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthsFrom = (all: string[]) => [...new Set(all.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 12))].sort((a, b) => a - b).join(",");
export function closure(b: { closedMonths: string; tempClosed: boolean }, now = new Date()): "Temporarily closed" | "Closed for the season" | null {
  if (b.tempClosed) return "Temporarily closed";
  return b.closedMonths.split(",").includes(String(Number(istDay(now).slice(5, 7)))) ? "Closed for the season" : null;
}
