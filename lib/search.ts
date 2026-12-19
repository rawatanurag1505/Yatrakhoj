import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { facilityList, kmBetween, parseAttrs } from "./attributes";
import { score } from "./enquiry";
import { closure } from "./closure";
import { isOpenNow, parseHours } from "./hours";
import { soundsLike } from "./translit";

// SRCH-07/08/10: the whole search state lives in the URL, so a filtered view can be shared and each chip is just a link without one param.
export const SORTS = { relevance: "Relevance", rating: "Rating", price_asc: "Price: low to high", price_desc: "Price: high to low", newest: "Newest", distance: "Distance" } as const;
export type Sort = keyof typeof SORTS;
export const FACILITIES = facilityList();
type Raw = { q?: string; sort?: string; cat?: string; dest?: string; rating?: string; max?: string; verified?: string; am?: string | string[]; open?: string; near?: string; radius?: string; bbox?: string };
export type Filters = { q: string; sort: Sort; cat: string; dest: string; rating: number; max: number; verified: boolean; am: string[]; open: boolean; near: string; radius: number; bbox: string };

// "30.48,79.08": coordinates, rounded to about a kilometre so a shared link doesn't give away where someone stands
const nums = (s: string | undefined, n: number) => !!s && s.split(",").length === n && s.split(",").every((x) => x.trim() !== "" && Number.isFinite(Number(x)));
const pair = (s: string | undefined, la: number, ln: number) => { if (!nums(s, 2)) return ""; const [a, b] = s!.split(",").map(Number); return Math.abs(a) <= la && Math.abs(b) <= ln ? `${a.toFixed(2)},${b.toFixed(2)}` : ""; };
const inBox = (s: string) => { const [a, b, c, d] = s.split(",").map(Number); return Math.abs(a) <= 90 && Math.abs(c) <= 90 && Math.abs(b) <= 180 && Math.abs(d) <= 180 && a < c && b < d; };
export function parseFilters(r: Raw, facilities = FACILITIES): Filters {
  const n = (s?: string) => { const v = Number(s); return Number.isFinite(v) && v > 0 ? v : 0; };
  return {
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

export async function searchBusinesses<I extends Prisma.BusinessInclude>(f: Filters, include: I) {
  const words = f.q.split(/\s+/).filter((w) => w.length > 1 && !["near", "in", "the"].includes(w.toLowerCase()));
  const inc = { ...include, destination: true };
  const run = async (match: Prisma.BusinessWhereInput) => (await db.business.findMany({
    where: {
      status: "approved", ...(f.cat && { category: { slug: f.cat } }),
      ...(f.rating && { rating: { gte: f.rating } }), ...(f.verified && { verifiedUntil: { gt: new Date() } }),
      // BIZ-05: a listing also shows under the destinations it serves; draft destinations stay out
      AND: [f.dest ? { OR: [{ destination: { slug: f.dest, published: true } }, { alsoIn: { some: { slug: f.dest, published: true } } }] } : { destination: { published: true } }, match],
    },
    include: inc,
  })) as unknown as (Prisma.BusinessGetPayload<{ include: I }> & { destination: Pt })[]; // destination is always included, for distances
  // every word must match name, category, destination or locality (SQLite LIKE is case-insensitive for ASCII)
  let list = await run({ AND: words.map((w) => ({ OR: [{ name: { contains: w, mode: "insensitive" } }, { nameHi: { contains: w, mode: "insensitive" } }, { category: { name: { contains: w, mode: "insensitive" } } }, { category: { nameHi: { contains: w, mode: "insensitive" } } }, { destination: { name: { contains: w, mode: "insensitive" } } }, { destination: { nameHi: { contains: w, mode: "insensitive" } } }, { locality: { name: { contains: w, mode: "insensitive" } } }, { locality: { nameHi: { contains: w, mode: "insensitive" } } }] })) });
  // SRCH-03: nothing matched as typed, so try words that sound alike (Devanagari, Hinglish, spelling variants)
  if (!list.length && words.length) {
    const all = await db.business.findMany({ where: { status: "approved" }, select: { id: true, ...NAME_TEXT, category: { select: NAME_TEXT }, destination: { select: NAME_TEXT }, locality: { select: NAME_TEXT } } });
    const ids = all.filter((b) => soundsLike(words.join(" "), [b, b.category, b.destination, b.locality].flatMap((x) => (x ? [x.name, x.nameHi ?? ""] : [])).join(" "))).map((b) => b.id);
    if (ids.length) list = await run({ id: { in: ids } });
  }
  const [bs, bw, bn, be] = f.bbox ? f.bbox.split(",").map(Number) : [];
  // price and facilities live in the attrs JSON and opening hours in theirs, so these filter here; a listing with no price can't meet a price cap
  const out = list.filter((b) => (!f.max || (b.priceFrom != null && b.priceFrom <= f.max)) && f.am.every((a) => ((parseAttrs(b.attrs).amenities as string[] | undefined) ?? []).includes(a))
    && (!f.open || (!closure(b) && isOpenNow(parseHours(b.hours)) === true))
    && (!f.radius || (kmFor(b, f) ?? 0) <= f.radius)
    && (!f.bbox || (b.lat != null && b.lng != null && b.lat >= bs && b.lat <= bn && b.lng >= bw && b.lng <= be)));
  const price = (b: { priceFrom: number | null }, none: number) => b.priceFrom ?? none;
  const km = (b: Parameters<typeof kmFor>[0]) => kmFor(b, f) ?? Infinity;
  // SRCH-13: rating and the capped plan boost, plus a name match, a filled-in profile and (when we know where they are) closeness
  const lower = words.map((w) => w.toLowerCase());
  const relevance = (b: (typeof list)[number]) => score(b)
    + (lower.some((w) => b.name.toLowerCase().includes(w)) ? 1 : 0)
    + [b.description.length >= 100, !!b.priceFrom, !!b.hours, b.lat != null].filter(Boolean).length * 0.1
    - (f.near && f.sort === "relevance" ? Math.min(km(b), 100) / 100 : 0);
  return out.sort(
    f.sort === "rating" ? (a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount
    : f.sort === "price_asc" ? (a, b) => price(a, Infinity) - price(b, Infinity)
    : f.sort === "price_desc" ? (a, b) => price(b, -1) - price(a, -1)
    : f.sort === "newest" ? (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
    : f.sort === "distance" ? (a, b) => km(a) - km(b) || score(b) - score(a)
    : (a, b) => relevance(b) - relevance(a));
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
