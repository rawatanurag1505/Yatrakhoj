// Destination guide content (DEST-02..09). Admins write plain text, one entry per line, with " | " between parts; the page turns it into blocks.
export const SECTIONS = [["reach", "How to reach"], ["best", "Best time to visit"], ["places", "Places to visit"], ["tips", "Travel tips"], ["faqs", "FAQs"], ["emergency", "Emergency information"], ["weather", "Weather"], ["nearby", "Nearby destinations"]] as const;
export type Section = (typeof SECTIONS)[number][0];
export const STALE_DAYS = 180;

export const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);
export const rows = (text: string) => lines(text).map((l) => l.split("|").map((x) => x.trim()));
export const hiddenSet = (hidden: string) => new Set(hidden.split(",").filter(Boolean));
export const isStale = (reviewedAt: Date, now = Date.now()) => now - reviewedAt.getTime() > STALE_DAYS * 86400_000;
// "2026-10-01" as "1 Oct 2026"
export const niceDay = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : s);

// DEST-06: Open-Meteo, a free forecast service that needs no key. Only the destination's coordinates are sent. Cached for 30 minutes by Next.
const WMO: [number, string][] = [[0, "Clear"], [3, "Partly cloudy"], [48, "Fog"], [57, "Drizzle"], [67, "Rain"], [77, "Snow"], [82, "Showers"], [86, "Snow showers"], [99, "Thunderstorm"]];
export const skyText = (code: number) => WMO.find(([max]) => code <= max)?.[1] ?? "Mixed";
export type Weather = { now: { temp: number; sky: string; at: string }; days: { day: string; sky: string; min: number; max: number }[] };
export function parseWeather(j: { current?: { temperature_2m?: number; weather_code?: number; time?: string }; daily?: { time?: string[]; weather_code?: number[]; temperature_2m_min?: number[]; temperature_2m_max?: number[] } }): Weather | null {
  const c = j.current, d = j.daily;
  if (typeof c?.temperature_2m !== "number" || typeof c.weather_code !== "number" || !c.time || !d?.time?.length) return null;
  return {
    now: { temp: Math.round(c.temperature_2m), sky: skyText(c.weather_code), at: c.time },
    days: d.time.slice(0, 5).map((day, i) => ({ day, sky: skyText(d.weather_code?.[i] ?? 0), min: Math.round(d.temperature_2m_min?.[i] ?? 0), max: Math.round(d.temperature_2m_max?.[i] ?? 0) })),
  };
}
export async function weatherFor(lat: number, lng: number): Promise<Weather | null> {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=Asia%2FKolkata&forecast_days=5`;
    const r = await fetch(url, { next: { revalidate: 1800 }, signal: AbortSignal.timeout(4000) });
    return r.ok ? parseWeather(await r.json()) : null;
  } catch { return null; } // the page shows a fallback message instead
}
