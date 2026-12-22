// PROF-07 / DASH-03: weekly opening hours, kept as JSON {"mon":"09:00-18:00","tue":"24h", ...}. A day that is missing is closed; an empty string means the owner never set hours.
import { istDate } from "./ist";
export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Day = (typeof DAYS)[number];
export type Hours = Partial<Record<Day, string>>;
export const DAY_NAME: Record<Day, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
const WINDOW = /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/;

export const parseHours = (json: string): Hours | null => { try { const v = JSON.parse(json); return v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch { return null; } };

// From the dashboard form: per day h_<day>_on, h_<day>_open, h_<day>_close, or h_<day>_all for "open 24 hours". null = a day has an open time that isn't before its close time.
// ponytail: a window can't cross midnight; an overnight business enters two days or picks 24 hours.
export function hoursFromForm(g: (k: string) => string): string | null {
  const out: Hours = {};
  for (const d of DAYS) {
    if (!g(`h_${d}_on`)) continue;
    if (g(`h_${d}_all`)) { out[d] = "24h"; continue; }
    const w = `${g(`h_${d}_open`)}-${g(`h_${d}_close`)}`;
    if (!WINDOW.test(w) || w.slice(0, 5) >= w.slice(6)) return null;
    out[d] = w;
  }
  return JSON.stringify(out);
}

// Contact preference from the dashboard form: calls = any | between | none, plus call_from and call_to.
// Returns what to store; undefined = the form didn't send it (leave as it is); null = the times don't make sense.
export function callsFromForm(g: (k: string) => string): string | null | undefined {
  const c = g("calls");
  if (c === "any") return "";
  if (c === "none") return "none";
  if (c !== "between") return undefined;
  const w = `${g("call_from")}-${g("call_to")}`;
  return WINDOW.test(w) && w.slice(0, 5) < w.slice(6) ? w : null;
}

// India Standard Time, whatever the server's clock zone
const ist = (now: Date) => { const t = istDate(now); return { day: DAYS[(t.getUTCDay() + 6) % 7], min: t.getUTCHours() * 60 + t.getUTCMinutes() }; };
const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const clock = (hhmm: string) => { const h = Number(hhmm.slice(0, 2)); return `${h % 12 || 12}:${hhmm.slice(3)} ${h < 12 ? "am" : "pm"}`; };

// null = no hours set, so we can't say
export function isOpenNow(h: Hours | null, now = new Date()): boolean | null {
  if (!h || !Object.keys(h).length) return null;
  const { day, min } = ist(now), w = h[day];
  if (!w) return false;
  return w === "24h" || (min >= mins(w.slice(0, 5)) && min < mins(w.slice(6)));
}
// "Open now · until 6:00 pm", "Closed now · opens Tuesday 9:00 am", or null when no hours are set
export function openLabel(h: Hours | null, now = new Date()): { open: boolean; text: string } | null {
  const open = isOpenNow(h, now);
  if (open === null || !h) return null;
  const { day, min } = ist(now), w = h[day];
  if (open) return { open, text: w === "24h" ? "Open 24 hours" : `Open now · until ${clock(w!.slice(6))}` };
  if (w && w !== "24h" && min < mins(w.slice(0, 5))) return { open, text: `Closed now · opens ${clock(w.slice(0, 5))}` };
  for (let i = 1; i <= 7; i++) { const d = DAYS[(DAYS.indexOf(day) + i) % 7], n = h[d]; if (n) return { open, text: `Closed now · opens ${DAY_NAME[d]} ${n === "24h" ? "" : clock(n.slice(0, 5))}`.trim() }; }
  return { open, text: "Closed" };
}
export const windowText = (w: string | undefined) => (!w ? "Closed" : w === "24h" ? "Open 24 hours" : `${clock(w.slice(0, 5))} to ${clock(w.slice(6))}`);
