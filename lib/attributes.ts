// BIZ-04 + Phase 3 groundwork (8.2): structured listing details, so booking, filters and the AI assistant can read them.
// ponytail: fields are defined in code per category group and stored as one JSON column; move to admin-defined
// attribute tables (the DRD's "attribute schema" on Category) when admins need to add fields without a deploy.
type Field =
  | { key: string; label: string; kind: "multi"; options: string[] }
  | { key: string; label: string; kind: "one"; options: string[] }
  | { key: string; label: string; kind: "time" }
  | { key: string; label: string; kind: "number"; max: number; unit?: string }
  | { key: string; label: string; kind: "list"; hint: string; max?: number }; // max = longest line kept (default 60)

const STAY_AMENITIES = ["Hot water", "Room heater", "Wi-Fi", "Power backup", "Parking", "Meals", "Mountain view", "Family friendly", "Pet friendly"];
export const FIELDS: Record<string, Field[]> = {
  Stay: [
    { key: "amenities", label: "Amenities", kind: "multi", options: STAY_AMENITIES },
    { key: "rooms", label: "Room types", kind: "list", hint: "One per line, e.g. Deluxe double, Dormitory bed" },
    { key: "checkIn", label: "Check-in", kind: "time" },
    { key: "checkOut", label: "Check-out", kind: "time" },
    { key: "policies", label: "Policies and house rules", kind: "list", hint: "One per line, e.g. Free cancellation up to 48 hours before check-in", max: 120 },
  ],
  Transport: [
    { key: "vehicles", label: "Vehicles", kind: "multi", options: ["Hatchback", "Sedan", "SUV", "Tempo Traveller", "Bus"] },
    { key: "perKm", label: "Rate per km", kind: "number", max: 500, unit: "₹" },
    { key: "amenities", label: "Services", kind: "multi", options: ["Airport/station pickup", "Outstation", "Char Dham packages", "Night driving"] },
  ],
  Travel: [
    { key: "difficulty", label: "Difficulty", kind: "one", options: ["Easy", "Moderate", "Hard"] },
    { key: "days", label: "Typical trip length", kind: "number", max: 30, unit: "days" },
    { key: "languages", label: "Languages", kind: "multi", options: ["Hindi", "English", "Garhwali"] },
    { key: "amenities", label: "Included", kind: "multi", options: ["Tents", "Meals", "Porter", "Gear on rent", "Permits", "First aid"] },
    { key: "packages", label: "Tour packages", kind: "list", hint: "One per line: name | length | price per person in ₹, e.g. Himalayan Day Trek | 1 day | 1800", max: 100 },
    { key: "itinerary", label: "Sample itinerary", kind: "list", hint: "One day per line: title: what happens", max: 220 },
    { key: "inclusions", label: "What's included", kind: "list", hint: "One per line, e.g. Guide and permits", max: 80 },
    { key: "exclusions", label: "What's not included", kind: "list", hint: "One per line, e.g. Personal expenses", max: 80 },
  ],
  Food: [
    { key: "cuisine", label: "Food", kind: "multi", options: ["North Indian", "Garhwali", "South Indian", "Chinese", "Snacks", "Tea and coffee"] },
    { key: "amenities", label: "Facilities", kind: "multi", options: ["Pure veg", "Seating", "Parcel", "Parking", "Washroom"] },
  ],
};
// what the price is per, shown next to it
export const PRICE_UNIT: Record<string, string> = { Stay: "per night", Transport: "per trip", Travel: "per person", Food: "per plate" };

export type Attrs = Record<string, string | number | string[]>;
// ADM-04: an admin can replace any choice list ("Stay.amenities" -> options); the rest use the lists above
export type Choices = Record<string, string[]>;
export const attrFields = (group: string, choices: Choices = {}): Field[] =>
  (FIELDS[group] ?? []).map((f) => ((f.kind === "multi" || f.kind === "one") && choices[`${group}.${f.key}`]?.length ? { ...f, options: choices[`${group}.${f.key}`] } : f));
export const facilityList = (choices: Choices = {}) =>
  [...new Set(Object.keys(FIELDS).flatMap((g) => attrFields(g, choices).flatMap((x) => (x.kind === "multi" && x.key === "amenities" ? x.options : []))))];
export const parseAttrs = (json: string): Attrs => { try { const v = JSON.parse(json); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; } };

// Keeps only known keys and allowed values, so the JSON column holds nothing a form didn't offer
export function attrsFromForm(group: string, get: (k: string) => string, getAll: (k: string) => string[], choices: Choices = {}): Attrs {
  const out: Attrs = {};
  for (const f of attrFields(group, choices)) {
    const k = `a_${f.key}`;
    if (f.kind === "multi") { const v = [...new Set(getAll(k))].filter((x) => f.options.includes(x)); if (v.length) out[f.key] = v; }
    else if (f.kind === "one") { const v = get(k); if (f.options.includes(v)) out[f.key] = v; }
    else if (f.kind === "time") { const v = get(k); if (/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) out[f.key] = v; }
    else if (f.kind === "number") { const v = Number(get(k)); if (get(k) && Number.isFinite(v) && v > 0 && v <= f.max) out[f.key] = Math.round(v * 10) / 10; }
    else { const v = get(k).split("\n").map((x) => x.trim().slice(0, f.max ?? 60)).filter(Boolean).slice(0, 12); if (v.length) out[f.key] = v; }
  }
  return out;
}

// "from ₹1,200" or "₹1,200 – ₹2,500", with the unit
export function priceText(from: number | null, to: number | null, group: string) {
  if (!from) return null;
  const r = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  return `${to && to > from ? `${r(from)} – ${r(to)}` : `from ${r(from)}`} ${PRICE_UNIT[group] ?? ""}`.trim();
}

// Prices in whole rupees, "to" optional but never below "from"; null = invalid
export function priceFromForm(fromRaw: string, toRaw: string): { priceFrom: number | null; priceTo: number | null } | null {
  const n = (s: string) => (s.trim() === "" ? null : Number(s));
  const from = n(fromRaw), to = n(toRaw);
  const ok = (v: number | null) => v === null || (Number.isInteger(v) && v > 0 && v <= 10_000_000);
  if (!ok(from) || !ok(to) || (to !== null && (from === null || to < from))) return null;
  return { priceFrom: from, priceTo: to };
}

// Pin must fall within 60 km of the destination centre: catches swapped or mistyped coordinates. null = invalid; empty clears it.
export function pinFromForm(raw: string, dest: { lat: number; lng: number }): { lat: number | null; lng: number | null } | null {
  if (!raw.trim()) return { lat: null, lng: null };
  const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(raw);
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  return kmBetween({ lat, lng }, dest) <= 60 ? { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 } : null;
}

// haversine, km
export function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
