// RANK-01: listing ranking model from the requirements document. Every factor is scored 0-100 and combined with
// admin-tunable weights; filters are applied by the caller before scoring. Paid placements stay separate (lib/placements.ts)
// and never change the organic score. Initial weights are a test configuration, tunable at /admin/ranking.
import { db } from "./db";
import { kmBetween, parseAttrs } from "./attributes";
import { completeness } from "./completeness";
import { closure } from "./closure";
import { isOpenNow, parseHours } from "./hours";
import { istDay } from "./ist";
import { soundsLike } from "./translit";

export type Factor = "relevance" | "destination" | "quality" | "reviews" | "engagement" | "availability";
export type Weights = Record<Factor, number>;
export const FACTORS: Factor[] = ["relevance", "destination", "quality", "reviews", "engagement", "availability"];

export type RankingConfig = {
  weights: Weights;
  bayes: { priorCount: number; priorMean: number };
  engagement: { windowDays: number; scale: number };
  newListing: { days: number; maxBoost: number };
  freshness: { fullDays: number; staleDays: number; floor: number };
};

export const DEFAULT_CONFIG: RankingConfig = {
  weights: { relevance: 30, destination: 25, quality: 15, reviews: 15, engagement: 10, availability: 5 },
  bayes: { priorCount: 5, priorMean: 4 },
  engagement: { windowDays: 90, scale: 25 },
  newListing: { days: 30, maxBoost: 6 },
  freshness: { fullDays: 90, staleDays: 365, floor: 40 },
};

export const cloneConfig = (c: RankingConfig): RankingConfig => JSON.parse(JSON.stringify(c)) as RankingConfig;

export const SETTING_KEYS = ["ranking.weights", "ranking.bayes", "ranking.engagement", "ranking.newListing", "ranking.freshness"] as const;

const parseObj = (s: string | undefined): Record<string, unknown> => {
  if (!s) return {};
  try { const v = JSON.parse(s); return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {}; } catch { return {}; }
};
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const num = (v: unknown, min: number, max: number, fallback: number) => (finite(v) && v >= min && v <= max ? v : fallback);
const int = (v: unknown, min: number, max: number, fallback: number) => (finite(v) && Number.isInteger(v) && v >= min && v <= max ? v : fallback);

// Missing or invalid values fall back to the defaults field by field, so one bad setting never breaks ranking.
export function parseConfig(values: Record<string, string | undefined>): RankingConfig {
  const c = cloneConfig(DEFAULT_CONFIG);
  const w = parseObj(values["ranking.weights"]);
  for (const k of FACTORS) c.weights[k] = num(w[k], 0, 100, c.weights[k]);
  const b = parseObj(values["ranking.bayes"]);
  c.bayes.priorCount = int(b.priorCount, 0, 1000, c.bayes.priorCount);
  c.bayes.priorMean = num(b.priorMean, 1, 5, c.bayes.priorMean);
  const e = parseObj(values["ranking.engagement"]);
  c.engagement.windowDays = int(e.windowDays, 1, 3650, c.engagement.windowDays);
  c.engagement.scale = num(e.scale, 0.01, 100000, c.engagement.scale);
  const n = parseObj(values["ranking.newListing"]);
  c.newListing.days = int(n.days, 0, 3650, c.newListing.days);
  c.newListing.maxBoost = num(n.maxBoost, 0, 100, c.newListing.maxBoost);
  const f = parseObj(values["ranking.freshness"]);
  c.freshness.fullDays = int(f.fullDays, 0, 3650, c.freshness.fullDays);
  c.freshness.staleDays = int(f.staleDays, 1, 3650, c.freshness.staleDays);
  if (c.freshness.staleDays <= c.freshness.fullDays) { c.freshness.fullDays = DEFAULT_CONFIG.freshness.fullDays; c.freshness.staleDays = DEFAULT_CONFIG.freshness.staleDays; }
  c.freshness.floor = num(f.floor, 0, 100, c.freshness.floor);
  return c;
}

export async function rankingConfig(): Promise<RankingConfig> {
  const rows = await db.setting.findMany({ where: { key: { in: [...SETTING_KEYS] } } });
  return parseConfig(Object.fromEntries(rows.map((r) => [r.key, r.value])));
}

export async function writeRankingConfig(cfg: RankingConfig) {
  const set = (key: string, value: unknown) => db.setting.upsert({ where: { key }, update: { value: JSON.stringify(value) }, create: { key, value: JSON.stringify(value) } });
  await db.$transaction([
    set("ranking.weights", cfg.weights), set("ranking.bayes", cfg.bayes), set("ranking.engagement", cfg.engagement),
    set("ranking.newListing", cfg.newListing), set("ranking.freshness", cfg.freshness),
  ]);
}

export async function resetRankingConfig() {
  await db.setting.deleteMany({ where: { key: { in: [...SETTING_KEYS] } } });
}

// Include for any query whose rows are passed to rankList/scoreListing. It is a superset of BusinessCard's cardInclude.
export const rankInclude = {
  category: true,
  destination: true,
  locality: { select: { name: true, nameHi: true } },
  alsoIn: { select: { id: true, slug: true } },
  photos: { orderBy: { position: "asc" }, take: 1 },
  _count: { select: { photos: true } },
} as const;

export type Rankable = {
  id: number;
  name: string;
  nameHi?: string | null;
  description: string;
  descriptionHi?: string | null;
  faqs?: string | null;
  attrs?: string | null;
  address?: string | null;
  website?: string | null;
  priceFrom: number | null;
  lat: number | null;
  lng: number | null;
  hours?: string;
  infoUpdatedAt?: Date | null;
  rating: number;
  reviewCount: number;
  tempClosed?: boolean;
  closedMonths?: string;
  approvedAt?: Date | null;
  createdAt?: Date | null;
  destination: { id?: number; slug?: string; name: string; nameHi?: string | null; lat: number; lng: number };
  alsoIn?: { id?: number; slug?: string }[];
  category?: { name: string; nameHi?: string | null } | null;
  locality?: { name: string; nameHi?: string | null } | null;
  _count?: { photos: number };
  photos?: unknown;
};

export type RankContext = {
  query?: string;
  destination?: { id?: number; slug?: string; lat?: number; lng?: number } | null;
  near?: { lat: number; lng: number } | null;
  radius?: number;
};

export type Engagement = { saves: number; whatsapp: number; calls: number };
export const ZERO_ENGAGEMENT: Engagement = { saves: 0, whatsapp: 0, calls: 0 };

export type Score = {
  total: number; // weighted sum, 0-100
  boost: number; // new-listing introductory boost, 0 unless enabled for the Recommended sort
  score: number; // total + boost, capped at 100; used for ordering
  factors: Record<Factor, number>;
};

const clamp = (n: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n));
const STOP = new Set(["near", "in", "the"]);
export const queryWords = (q: string) => q.trim().split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w.toLowerCase()));

const lower = (s: string | null | undefined) => (s ?? "").normalize("NFC").toLowerCase();
const join = (...xs: (string | null | undefined)[]) => xs.filter(Boolean).join(" ");
const attrText = (json?: string | null) => {
  if (!json) return "";
  const a = parseAttrs(json);
  return Object.values(a).flatMap((v) => (Array.isArray(v) ? v : [v])).join(" ");
};
const photoCount = (b: Rankable) => b._count?.photos ?? (typeof b.photos === "number" ? b.photos : Array.isArray(b.photos) ? b.photos.length : 0);

// RANK-02: search relevance is the average best field match per query word (name 1.0, category/locality 0.7,
// destination 0.6, attrs/services 0.5, description/FAQs 0.4); a sound-alike match is worth 0.8 of an exact one.
export function relevanceScore(b: Rankable, query = ""): number {
  const words = queryWords(query);
  if (!words.length) return 100;
  const nameText = lower(join(b.name, b.nameHi));
  const full = words.map((w) => lower(w)).join(" ");
  if (words.length > 1 && nameText.includes(full)) return 100;
  const fields: [string, number][] = [
    [nameText, 1],
    [lower(join(b.category?.name, b.category?.nameHi, b.locality?.name, b.locality?.nameHi)), 0.7],
    [lower(join(b.destination?.name, b.destination?.nameHi)), 0.6],
    [lower(attrText(b.attrs)), 0.5],
    [lower(join(b.description, b.descriptionHi, b.faqs, b.address)), 0.4],
  ];
  const total = words.reduce((sum, raw) => {
    const token = lower(raw);
    let best = 0;
    for (const [text, weight] of fields) {
      if (!text) continue;
      if (text.includes(token)) { best = Math.max(best, weight); continue; }
      if (best < weight * 0.8 && soundsLike(token, text)) best = Math.max(best, weight * 0.8);
    }
    return sum + best;
  }, 0);
  return clamp((total / words.length) * 100);
}

// RANK-03: destination match. With a visitor location, grade by distance from it; otherwise grade by primary
// destination (100) vs service area (75), with up to 20 points off for being far from the destination centre.
const DEST_PENALTY_KM = 25;
export function destinationScore(b: Rankable, ctx: RankContext = {}): number {
  if (ctx.near) {
    const here = b.lat != null && b.lng != null ? { lat: b.lat, lng: b.lng } : b.destination ? { lat: b.destination.lat, lng: b.destination.lng } : null;
    if (!here) return 0;
    const km = kmBetween(ctx.near, here), scale = ctx.radius && ctx.radius > 0 ? ctx.radius : 50;
    return clamp(100 * (1 - km / scale));
  }
  const dest = ctx.destination;
  if (!dest) return 100;
  const same = (x: { id?: number; slug?: string }) => (dest.id != null && x.id === dest.id) || (!!dest.slug && x.slug === dest.slug);
  const primary = same(b.destination), serves = (b.alsoIn ?? []).some(same);
  if (!primary && !serves) return 0;
  let score = primary ? 100 : 75;
  if (dest.lat != null && dest.lng != null && b.lat != null && b.lng != null) {
    const km = kmBetween({ lat: dest.lat, lng: dest.lng }, { lat: b.lat, lng: b.lng });
    score -= Math.min(20, (km / DEST_PENALTY_KM) * 20);
  }
  return clamp(score);
}

// RANK-04: listing quality = 80% profile completeness + 20% freshness of the traveller-facing details.
export function freshnessScore(infoUpdatedAt: Date | null | undefined, cfg: RankingConfig = DEFAULT_CONFIG, now = new Date()): number {
  if (!infoUpdatedAt) return cfg.freshness.floor;
  const days = Math.max(0, (now.getTime() - infoUpdatedAt.getTime()) / 86400_000);
  const { fullDays, staleDays, floor } = cfg.freshness;
  if (days <= fullDays) return 100;
  if (days >= staleDays) return floor;
  return 100 - ((days - fullDays) / (staleDays - fullDays)) * (100 - floor);
}
export function qualityScore(b: Rankable, cfg: RankingConfig = DEFAULT_CONFIG, now = new Date()): number {
  const comp = completeness({
    id: b.id, description: b.description ?? "", priceFrom: b.priceFrom ?? null, lat: b.lat ?? null,
    hours: b.hours ?? "", attrs: b.attrs ?? "", faqs: b.faqs ?? "", website: b.website ?? null, photos: photoCount(b),
  }).percent;
  return clamp(0.8 * comp + 0.2 * freshnessScore(b.infoUpdatedAt, cfg, now));
}

// RANK-05: Bayesian rating pulls listings with one or two reviews toward the prior mean, so a single 5-star
// review cannot outrank a listing with many consistent reviews. Normalised to 0-100.
export function bayesRating(b: { rating: number; reviewCount: number }, cfg: RankingConfig = DEFAULT_CONFIG): number {
  const C = cfg.bayes.priorCount, m = cfg.bayes.priorMean, n = Math.max(0, b.reviewCount || 0);
  const r = n ? clamp(b.rating || 0, 1, 5) : m;
  const denom = C + n;
  return denom > 0 ? (C * m + r * n) / denom : m;
}
export function reviewScore(b: { rating: number; reviewCount: number }, cfg: RankingConfig = DEFAULT_CONFIG): number {
  return clamp(((bayesRating(b, cfg) - 1) / 4) * 100);
}

// RANK-06: deduped engagement: unique saves + unique WhatsApp clicks + unique call clicks per business in the
// configured rolling window, saturated with 100 * (1 - e^(-S / K)) so a very busy listing cannot dominate forever.
export function engagementScore(e: Engagement = ZERO_ENGAGEMENT, cfg: RankingConfig = DEFAULT_CONFIG): number {
  const s = Math.max(0, (e.saves || 0) + (e.whatsapp || 0) + (e.calls || 0));
  if (!s) return 0;
  const scale = cfg.engagement.scale > 0 ? cfg.engagement.scale : DEFAULT_CONFIG.engagement.scale;
  return clamp(100 * (1 - Math.exp(-s / scale)));
}

// RANK-07: availability: closed (temporary or seasonal) = 0, open now = 100, unknown hours = 70, closed now = 40.
export function availabilityScore(b: Pick<Rankable, "closedMonths" | "tempClosed" | "hours">, now = new Date()): number {
  if (closure({ closedMonths: b.closedMonths ?? "", tempClosed: !!b.tempClosed }, now)) return 0;
  const open = isOpenNow(parseHours(b.hours ?? ""), now);
  return open === true ? 100 : open === null ? 70 : 40;
}

// RANK-08: new-listing introductory exposure. Bounded and decaying, applied only to the Recommended sort after filters.
export function newListingBoost(b: { approvedAt?: Date | null; createdAt?: Date | null }, cfg: RankingConfig = DEFAULT_CONFIG, now = new Date()): number {
  const days = cfg.newListing.days, max = cfg.newListing.maxBoost;
  if (days <= 0 || max <= 0) return 0;
  const since = b.approvedAt ?? b.createdAt;
  if (!since) return 0;
  const age = (now.getTime() - since.getTime()) / 86400_000;
  if (age >= days) return 0;
  return max * (1 - Math.max(0, age) / days);
}

export type ScoreOpts = { cfg?: RankingConfig; now?: Date; engagement?: Engagement; availability?: number; applyNewListingBoost?: boolean };

export function scoreListing(b: Rankable, ctx: RankContext = {}, opts: ScoreOpts = {}): Score {
  const cfg = opts.cfg ?? DEFAULT_CONFIG, now = opts.now ?? new Date();
  const factors: Record<Factor, number> = {
    relevance: relevanceScore(b, ctx.query ?? ""),
    destination: destinationScore(b, ctx),
    quality: qualityScore(b, cfg, now),
    reviews: reviewScore(b, cfg),
    engagement: engagementScore(opts.engagement, cfg),
    availability: opts.availability ?? availabilityScore(b, now), // a score passed in is for the traveller's own dates
  };
  const sum = FACTORS.reduce((s, k) => s + Math.max(0, cfg.weights[k] || 0), 0);
  const weights = sum > 0 ? cfg.weights : DEFAULT_CONFIG.weights, totalW = sum > 0 ? sum : 100;
  const total = clamp(FACTORS.reduce((s, k) => s + factors[k] * Math.max(0, weights[k] || 0), 0) / totalW);
  const boost = opts.applyNewListingBoost ? newListingBoost(b, cfg, now) : 0;
  return { total, boost, score: clamp(total + boost), factors };
}

export type Ranked<T> = { item: T; score: Score };

// RANK-09: deterministic tie-breakers: total score, relevance, Bayesian review score, review count, then id.
export function compareRecommended<T extends Rankable>(a: Ranked<T>, b: Ranked<T>): number {
  return b.score.score - a.score.score
    || b.score.factors.relevance - a.score.factors.relevance
    || b.score.factors.reviews - a.score.factors.reviews
    || (b.item.reviewCount ?? 0) - (a.item.reviewCount ?? 0)
    || (a.item.id ?? 0) - (b.item.id ?? 0);
}

export type SortKey = "relevance" | "rating" | "price_asc" | "price_desc" | "newest" | "distance";

// RANK-09: every sort is deterministic. Top rated uses the Bayesian rating (so one 5-star review doesn't win),
// price sorts put listings without a price last, and ties fall back to the Recommended order.
export function sortRanked<T extends Rankable>(ranked: Ranked<T>[], sort: SortKey, opts: { cfg?: RankingConfig; km?: (b: T) => number } = {}): Ranked<T>[] {
  const cfg = opts.cfg ?? DEFAULT_CONFIG, km = opts.km ?? (() => Infinity);
  const price = (b: { priceFrom: number | null }, none: number) => b.priceFrom ?? none;
  return [...ranked].sort(
    sort === "rating" ? (a, b) => bayesRating(b.item, cfg) - bayesRating(a.item, cfg) || (b.item.reviewCount ?? 0) - (a.item.reviewCount ?? 0) || a.item.id - b.item.id
    : sort === "price_asc" ? (a, b) => price(a.item, Infinity) - price(b.item, Infinity) || compareRecommended(a, b)
    : sort === "price_desc" ? (a, b) => price(b.item, -1) - price(a.item, -1) || compareRecommended(a, b)
    : sort === "newest" ? (a, b) => (b.item.createdAt?.getTime() ?? 0) - (a.item.createdAt?.getTime() ?? 0) || compareRecommended(a, b)
    : sort === "distance" ? (a, b) => km(a.item) - km(b.item) || compareRecommended(a, b)
    : compareRecommended
  );
}

// Paid placements stay in lib/placements.ts; they are shown separately and never enter the organic list or score.
export function organicOnly<T extends { id: number }>(list: T[], sponsored: { id: number }[]): T[] {
  if (!sponsored.length) return list;
  const ids = new Set(sponsored.map((s) => s.id));
  return list.filter((b) => !ids.has(b.id));
}

export type RankOpts = {
  cfg?: RankingConfig;
  now?: Date;
  engagement?: Map<number, Engagement>;
  availability?: Map<number, number>;
  applyNewListingBoost?: boolean;
};

export function scoreAll<T extends Rankable>(items: T[], ctx: RankContext = {}, opts: RankOpts = {}): Ranked<T>[] {
  const cfg = opts.cfg ?? DEFAULT_CONFIG, now = opts.now ?? new Date();
  return items.map((item) => ({
    item,
    score: scoreListing(item, ctx, { cfg, now, engagement: opts.engagement?.get(item.id), availability: opts.availability?.get(item.id), applyNewListingBoost: opts.applyNewListingBoost }),
  }));
}

type SaveRow = { refId: number; userId: number };
type ClickRow = { businessId: number | null; type: string; userId: number | null; sessionId: string };

// RANK-06: dedupe per visitor per action: a signed-in user counts once per business however many trips they save it to
// or sessions they click from; a guest counts once per session. Saves and each click type are added separately.
export function aggregateEngagement(saves: SaveRow[], clicks: ClickRow[]): Map<number, Engagement> {
  const out = new Map<number, Engagement>();
  const entry = (id: number) => {
    let e = out.get(id);
    if (!e) { e = { saves: 0, whatsapp: 0, calls: 0 }; out.set(id, e); }
    return e;
  };
  const seenSaves = new Map<number, Set<number>>(), seenClicks = new Map<string, Set<string>>();
  for (const s of saves) {
    let set = seenSaves.get(s.refId);
    if (!set) { set = new Set(); seenSaves.set(s.refId, set); }
    if (!set.has(s.userId)) { set.add(s.userId); entry(s.refId).saves++; }
  }
  for (const c of clicks) {
    if (c.businessId == null) continue;
    const visitor = c.userId != null ? `u:${c.userId}` : `s:${c.sessionId}`;
    const key = `${c.businessId}:${c.type}`;
    let set = seenClicks.get(key);
    if (!set) { set = new Set(); seenClicks.set(key, set); }
    if (!set.has(visitor)) {
      set.add(visitor);
      if (c.type === "whatsapp_click") entry(c.businessId).whatsapp++;
      else if (c.type === "call_click") entry(c.businessId).calls++;
    }
  }
  return out;
}

// RANK-06: two batch queries for all candidates (no per-listing queries). Saves come from trips (aggregate, no personal
// data exposed); contact clicks come from stored events, which are already consent-gated.
export async function engagementFor(ids: number[], cfg: RankingConfig = DEFAULT_CONFIG, now = new Date()): Promise<Map<number, Engagement>> {
  if (!ids.length) return new Map();
  const since = new Date(now.getTime() - cfg.engagement.windowDays * 86400_000), sinceDay = istDay(since.getTime());
  const [saves, clicks] = await Promise.all([
    db.tripItem.findMany({ where: { kind: "business", refId: { in: ids }, createdAt: { gte: since } }, select: { refId: true, trip: { select: { userId: true } } } }),
    db.event.findMany({ where: { businessId: { in: ids }, type: { in: ["whatsapp_click", "call_click"] }, day: { gte: sinceDay } }, select: { businessId: true, type: true, userId: true, sessionId: true } }),
  ]);
  return aggregateEngagement(saves.map((s) => ({ refId: s.refId, userId: s.trip.userId })), clicks);
}

export async function rankScored<T extends Rankable>(items: T[], ctx: RankContext = {}, opts: RankOpts = {}): Promise<Ranked<T>[]> {
  const cfg = opts.cfg ?? (await rankingConfig()), now = opts.now ?? new Date();
  const engagement = opts.engagement ?? (await engagementFor(items.map((i) => i.id), cfg, now));
  return scoreAll(items, ctx, { cfg, now, engagement, applyNewListingBoost: opts.applyNewListingBoost }).sort(compareRecommended);
}

export async function rankList<T extends Rankable>(items: T[], ctx: RankContext = {}, opts: RankOpts = {}): Promise<T[]> {
  return (await rankScored(items, ctx, opts)).map((r) => r.item);
}
