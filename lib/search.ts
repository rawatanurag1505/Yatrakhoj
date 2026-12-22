import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { facilityList, kmBetween, parseAttrs } from "./attributes";
import { engagementFor, queryWords, rankingConfig, scoreAll, sortRanked, type RankContext, type Rankable } from "./ranking";
import { closure, TRIP_SCORE, tripStatus, type TripStatus } from "./closure";
import { isDay, nights, todayIst } from "./bookings";
import { isOpenNow, parseHours } from "./hours";
import { soundsLike } from "./translit";

// SRCH-07/08/10: the whole search state lives in the URL, so a filtered view can be shared and each chip is just a link without one param.
export const SORTS = { relevance: "Recommended", rating: "Top rated", price_asc: "Lowest price", price_desc: "Highest price", newest: "Newest", distance: "Nearest" } as const;
export type Sort = keyof typeof SORTS;
export const FACILITIES = facilityList();
type Raw = { q?: string; sort?: string; cat?: string; dest?: string; rating?: string; max?: string; verified?: string; am?: string | string[]; open?: string; near?: string; radius?: string; bbox?: string; from?: string; to?: string };
export type Filters = { q: string; sort: Sort; cat: string; dest: string; rating: number; max: number; verified: boolean; am: string[]; open: boolean; near: string; radius: number; bbox: string; from: string; to: string };

// "30.48,79.08": coordinates, rounded to about a kilometre so a shared link doesn't give away where someone stands
const nums = (s: string | undefined, n: number) => !!s && s.split(",").length === n && s.split(",").every((x) => x.trim() !== "" && Number.isFinite(Number(x)));
const pair = (s: string | undefined, la: number, ln: number) => { if (!nums(s, 2)) return ""; const [a, b] = s!.split(",").map(Number); return Math.abs(a) <= la && Math.abs(b) <= ln ? `${a.toFixed(2)},${b.toFixed(2)}` : ""; };
const inBox = (s: string) => { const [a, b, c, d] = s.split(",").map(Number); return Math.abs(a) <= 90 && Math.abs(c) <= 90 && Math.abs(b) <= 180 && Math.abs(d) <= 180 && a < c && b < d; };
export function parseFilters(r: Raw, facilities = FACILITIES): Filters {
  const n = (s?: string) => { const v = Number(s); return Number.isFinite(v) && v > 0 ? v : 0; };
  // travel dates: a past or impossible arrival, or a trip over a year, drops both; leaving on or before arrival means one day
  let from = isDay(r.from ?? "") && r.from! >= todayIst() ? r.from! : "", to = from && isDay(r.to ?? "") && r.to! > from ? r.to! : "";
  if (to && nights(from, to).length > 365) from = to = "";
  return {
    from, to,
    q: (r.q ?? "").trim().slice(0, 100), sort: r.sort && r.sort in SORTS ? (r.sort as Sort) : "relevance",
    cat: (r.cat ?? "").slice(0, 60), dest: (r.dest ?? "").slice(0, 60), rating: [3, 4].includes(n(r.rating)) ? n(r.rating) : 0, max: Math.min(n(r.max), 10_000_000),
    verified: r.verified === "1", am: [r.am ?? []].flat().filter((a) => facilities.includes(a)),
    open: r.open === "1", near: pair(r.near, 90, 180), radius: [5, 10, 25, 50, 100].includes(n(r.radius)) ? n(r.radius) : 0, bbox: nums(r.bbox, 4) && inBox(r.bbox!) ? r.bbox!.split(",").map((x) => Math.round(Number(x) * 1000) / 1000).join(",") : "",
  };
}
// the URL for these filters, with some changed or removed; empty values and defaults are left out
export function searchHref(f: Filters, over: Partial<Record<keyof Filters, string | number | boolean | string[] | undefined>> = {}) {
  const v = { ...f, ...over } as Record<string, unknown>, p = new URLSearchParams();
  for (const [k, x] of Object.entries(v)) {
    if (Array.isArray(x)) x.forEach((a) => p.append(k, String(a)));
    else if (x && !(k === "sort" && x === "relevance")) p.set(k, x === true ? "1" : String(x));
  }
  return `/search${p.size ? `?${p}` : ""}`;
}

type Pt = { lat: number; lng: number };
const point = (b: { lat: number | null; lng: number | null; destination: Pt }): Pt => (b.lat != null && b.lng != null ? { lat: b.lat, lng: b.lng } : b.destination);
// SRCH-11: distance from "near me", or from the destination centre when a destination is chosen and the visitor shared no location
export function kmFor(b: { lat: number | null; lng: number | null; destination: Pt }, f: Filters): number | null {
  const [la, ln] = f.near ? f.near.split(",").map(Number) : f.dest ? [b.destination.lat, b.destination.lng] : [NaN, NaN];
  return Number.isNaN(la) ? null : kmBetween({ lat: la, lng: ln }, point(b));
}
const NAME_TEXT = { name: true, nameHi: true } as const;

// RANK-01: every local filter runs before scoring, so ranking only orders the listings that already qualify; it never adds or removes one.
// Price and facilities live in the attrs JSON and opening hours in theirs; a listing with no price can't meet a price cap.
export function matchesFilters(b: { priceFrom: number | null; attrs?: string | null; hours?: string | null; lat: number | null; lng: number | null; destination: Pt; closedMonths?: string | null; tempClosed?: boolean | null }, f: Filters): boolean {
  const [bs, bw, bn, be] = f.bbox ? f.bbox.split(",").map(Number) : [];
  return (!f.max || (b.priceFrom != null && b.priceFrom <= f.max))
    && f.am.every((a) => ((parseAttrs(b.attrs ?? "").amenities as string[] | undefined) ?? []).includes(a))
    && (!f.open || (!closure({ closedMonths: b.closedMonths ?? "", tempClosed: !!b.tempClosed }) && isOpenNow(parseHours(b.hours ?? "")) === true))
    && (!f.radius || (kmFor(b, f) ?? 0) <= f.radius)
    && (!f.bbox || (b.lat != null && b.lng != null && b.lat >= bs && b.lat <= bn && b.lng >= bw && b.lng <= be));
}

// Nearest without a location or destination falls back to Recommended (RANK-09), including the new-listing boost.
export const effectiveSort = (f: Pick<Filters, "sort" | "near" | "dest">): Sort => (f.sort === "distance" && !(f.near || f.dest) ? "relevance" : f.sort);

export async function searchBusinesses<I extends Prisma.BusinessInclude>(f: Filters, include: I, opts: { exclude?: number[]; onMatched?: (ids: number[]) => void; onTrip?: (status: Map<number, TripStatus>) => void } = {}) {
  const words = queryWords(f.q), excluded = new Set(opts.exclude ?? []);
  // ranking needs the extra relations below; they are always fetched internally and remain invisible to cardInclude callers
  const inc = { ...include, destination: true, locality: { select: { name: true, nameHi: true } }, alsoIn: { select: { id: true, slug: true } }, _count: { select: { photos: true } } };
  const run = async (match: Prisma.BusinessWhereInput) => (await db.business.findMany({
    where: {
      status: "approved", ...(f.cat && { category: { slug: f.cat } }),
      ...(f.rating && { rating: { gte: f.rating } }), ...(f.verified && { verifiedUntil: { gt: new Date() } }),
      // BIZ-05: a listing also shows under the destinations it serves; draft destinations stay out
      AND: [f.dest ? { OR: [{ destination: { slug: f.dest, published: true } }, { alsoIn: { some: { slug: f.dest, published: true } } }] } : { destination: { published: true } }, match],
    },
    include: inc,
  })) as unknown as (Prisma.BusinessGetPayload<{ include: I }> & { destination: Pt })[]; // destination is always included, for distances
  // every word must match name, description, services, category, destination or locality (SQLite LIKE is case-insensitive for ASCII)
  let list = await run({ AND: words.map((w) => ({ OR: [
    { name: { contains: w, mode: "insensitive" } }, { nameHi: { contains: w, mode: "insensitive" } },
    { description: { contains: w, mode: "insensitive" } }, { descriptionHi: { contains: w, mode: "insensitive" } },
    { attrs: { contains: w, mode: "insensitive" } }, { faqs: { contains: w, mode: "insensitive" } },
    { category: { name: { contains: w, mode: "insensitive" } } }, { category: { nameHi: { contains: w, mode: "insensitive" } } },
    { destination: { name: { contains: w, mode: "insensitive" } } }, { destination: { nameHi: { contains: w, mode: "insensitive" } } },
    { locality: { name: { contains: w, mode: "insensitive" } } }, { locality: { nameHi: { contains: w, mode: "insensitive" } } },
  ] })) });
  // SRCH-03: nothing matched as typed, so try words that sound alike (Devanagari, Hinglish, spelling variants)
  if (!list.length && words.length) {
    const all = await db.business.findMany({ where: { status: "approved" }, select: { id: true, ...NAME_TEXT, category: { select: NAME_TEXT }, destination: { select: NAME_TEXT }, locality: { select: NAME_TEXT } } });
    const ids = all.filter((b) => soundsLike(words.join(" "), [b, b.category, b.destination, b.locality].flatMap((x) => (x ? [x.name, x.nameHi ?? ""] : [])).join(" "))).map((b) => b.id);
    if (ids.length) list = await run({ id: { in: ids } });
  }
  // Sponsored listings are kept out of organic scoring entirely; the slot picks its cap from matching listings afterwards.
  // onMatched reports every listing that qualifies (including excluded sponsored ones) so the search slot can filter by query.
  const matched = list.filter((b) => matchesFilters(b, f));
  opts.onMatched?.(matched.map((b) => b.id));
  const out = matched.filter((b) => !excluded.has(b.id));
  type Row = (typeof out)[number] & Rankable;
  const km = (b: Row) => kmFor(b, f) ?? Infinity;
  const cfg = await rankingConfig();
  const dest = f.dest ? await db.destination.findUnique({ where: { slug: f.dest }, select: { id: true, slug: true, lat: true, lng: true } }) : null;
  const [la, ln] = f.near ? f.near.split(",").map(Number) : [NaN, NaN];
  const ctx: RankContext = {
    query: f.q,
    destination: dest ? { id: dest.id, slug: dest.slug, lat: dest.lat, lng: dest.lng } : null,
    near: Number.isFinite(la) && Number.isFinite(ln) ? { lat: la, lng: ln } : null,
    radius: f.radius,
  };
  const now = new Date();
  const engagement = await engagementFor(out.map((b) => b.id), cfg, now);
  const sort = effectiveSort(f);
  const trip = f.from ? await tripFor(matched.map((b) => b.id), f.from, f.to) : null;
  if (trip) opts.onTrip?.(trip);
  const availability = trip ? new Map([...trip].map(([id, s]) => [id, TRIP_SCORE[s]])) : undefined;
  const ranked = scoreAll(out as unknown as Row[], ctx, { cfg, now, engagement, availability, applyNewListingBoost: sort === "relevance" });
  return sortRanked(ranked, sort, { cfg, km }).map((r) => r.item);
}

// One query for every match. A stay's departure day isn't a night there; for everything else it's still a day of the trip.
async function tripFor(ids: number[], from: string, to: string) {
  const last = to || from, nextDay = new Date(Date.parse(`${last}T00:00:00Z`) + 86400_000).toISOString().slice(0, 10);
  const stayDays = to ? nights(from, to) : [from], allDays = nights(from, nextDay);
  const rows = await db.business.findMany({
    where: { id: { in: ids } },
    select: { id: true, closedMonths: true, tempClosed: true, hours: true, category: { select: { groupName: true } }, units: { select: { days: { where: { quantity: 0, day: { gte: from, lte: last } }, select: { day: true } } } } },
  });
  return new Map(rows.map((b) => [b.id, tripStatus(b, b.category.groupName === "Stay" ? stayDays : allDays)]));
}

// SRCH-14: edit distance, for "did you mean"
export function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
// each word that matches nothing is swapped for the closest known word (one slip for short words, two for long); null = nothing to suggest
export function didYouMean(q: string, vocab: string[]) {
  const known = new Set(vocab.map((v) => v.toLowerCase()));
  let changed = false;
  const out = q.split(/\s+/).map((w) => {
    const l = w.toLowerCase();
    if (l.length < 4 || [...known].some((k) => k.includes(l))) return w;
    const best = [...known].map((k) => [k, distance(l, k)] as const).filter(([, n]) => n <= (l.length < 6 ? 1 : 2)).sort((a, b) => a[1] - b[1])[0];
    if (!best) return w;
    changed = true; return best[0];
  }).join(" ");
  return changed ? out : null;
}
export async function vocabulary() {
  const [b, d, c] = await Promise.all([db.business.findMany({ where: { status: "approved" }, select: { name: true } }), db.destination.findMany({ select: { name: true } }), db.category.findMany({ select: { name: true } })]);
  return [...b, ...d, ...c].flatMap((x) => x.name.split(/\s+/)).filter((w) => w.length > 3);
}

// SRCH-05: the admin's list (Setting "popular_searches", comma-separated) first, then the most frequent searches of the last 30 days that found something.
// Counts come from visitors who accepted analytics, so a quiet site shows only the curated ones.
export async function popularSearches(limit = 6) {
  const since = new Date(Date.now() - 30 * 86400_000);
  const [set, ev] = await Promise.all([db.setting.findUnique({ where: { key: "popular_searches" } }), db.event.findMany({ where: { type: "search_performed", createdAt: { gt: since } }, select: { props: true }, take: 3000 })]);
  const counts = new Map<string, number>();
  for (const e of ev) { try { const p = JSON.parse(e.props) as { q?: string; results?: number }; const q = (p.q ?? "").trim().toLowerCase(); if (q.length > 1 && p.results) counts.set(q, (counts.get(q) ?? 0) + 1); } catch {} }
  const curated = (set?.value ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return [...new Set([...curated, ...[...counts].sort((a, b) => b[1] - a[1]).map(([q]) => q)])].slice(0, limit);
}
