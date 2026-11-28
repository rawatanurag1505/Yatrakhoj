// ANL-06: anonymised category benchmarks. A listing's own conversion rates against the median of other approved listings in
// the same destination (or, with too few of them, the same category) over the same period. Peers are never named, and a
// benchmark is only shown when enough peers have enough traffic that neither the median, "ahead of N%" nor the peer count
// can be traced back to one business. The thresholds are admin settings (/admin/benchmarks) with a hard floor on peers.
import { db } from "./db";

export type Cfg = { minPeers: number; minBase: number; band: number };
export const DEFAULTS: Cfg = { minPeers: 5, minBase: 20, band: 0.1 }; // 5 peers with 20+ in the rate's denominator; within 10% of the median is "in line"
export const FLOOR_PEERS = 3; // never lower: with fewer peers a median is close to one business's own numbers

export async function benchmarkConfig(): Promise<Cfg> {
  const rows = await db.setting.findMany({ where: { key: { startsWith: "benchmark." } } }), get = (k: string) => rows.find((r) => r.key === `benchmark.${k}`)?.value;
  const peers = Number(get("minPeers")), base = Number(get("minBase")), band = Number(get("bandPct"));
  return {
    minPeers: Number.isInteger(peers) && peers >= FLOOR_PEERS ? peers : DEFAULTS.minPeers,
    minBase: Number.isInteger(base) && base >= 1 ? base : DEFAULTS.minBase,
    band: get("bandPct") !== undefined && band >= 0 && band <= 50 ? band / 100 : DEFAULTS.band,
  };
}

const RATES = [
  ["search_to_view", "Search impression to profile view", "search_impression", "profile_view"],
  ["view_to_whatsapp", "Profile view to WhatsApp click", "profile_view", "whatsapp_click"],
  ["view_to_enquiry", "Profile view to enquiry", "profile_view", "enquiry"],
] as const;

export const fmtRate = (n: number) => `${(n * 100).toFixed(n < 0.1 ? 1 : 0)}%`;

export type Verdict = "above" | "in line" | "below";
// destination = peers in the same destination; category = the whole category, used when too few local peers have traffic
export type Scope = "destination" | "category";
export type Row = {
  key: string; label: string; you: number | null; median: number | null; ahead: number | null; verdict: Verdict | null; scope: Scope | null;
  where: string | null; // the destination's name, or "all destinations"
  peers: number | null; // how many similar listings the comparison is based on (always at least minPeers)
  gap: number | null; prevGap: number | null; // you minus the median in percentage points, now and in the previous period (null when that period had no comparable result)
};

const rate = (t: Record<string, number> | undefined, over: string, of: string, cfg: Cfg) => ((t?.[over] ?? 0) >= cfg.minBase ? (t![of] ?? 0) / t![over] : null);

// Pure part: where `you` sits among `peers`' rates. Null until there are enough peers.
export function rank(you: number | null, peers: number[], cfg: Cfg = DEFAULTS): Pick<Row, "median" | "ahead" | "verdict"> {
  if (you === null || peers.length < cfg.minPeers) return { median: null, ahead: null, verdict: null };
  const s = [...peers].sort((a, b) => a - b), mid = s.length >> 1, median = s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  const verdict = you > median * (1 + cfg.band) ? "above" : you < median * (1 - cfg.band) ? "below" : "in line";
  return { median, ahead: Math.round((peers.filter((p) => p < you).length / peers.length) * 100), verdict };
}

type Biz = { id: number; categoryId: number; destinationId: number };
type Range = { from: string; to: string };
type Base = Omit<Row, "prevGap">;

async function compare(b: Biz, r: Range, cfg: Cfg, destName: string): Promise<Base[]> {
  const peers = await db.business.findMany({ where: { categoryId: b.categoryId, status: "approved", id: { not: b.id } }, select: { id: true, destinationId: true } });
  const ids = [b.id, ...peers.map((x) => x.id)], local = new Set(peers.filter((x) => x.destinationId === b.destinationId).map((x) => x.id));
  const [ev, enq] = await Promise.all([
    db.event.groupBy({ by: ["businessId", "type"], where: { businessId: { in: ids }, day: { gte: r.from, lte: r.to }, type: { in: ["search_impression", "profile_view", "whatsapp_click"] } }, _count: true }),
    db.enquiry.groupBy({ by: ["businessId"], where: { businessId: { in: ids }, createdAt: { gte: new Date(`${r.from}T00:00:00+05:30`), lte: new Date(`${r.to}T23:59:59.999+05:30`) } }, _count: true }),
  ]);
  const t = new Map<number, Record<string, number>>(ids.map((i) => [i, {}]));
  for (const e of ev) t.get(e.businessId!)![e.type] = e._count;
  for (const e of enq) t.get(e.businessId)!.enquiry = e._count;
  // the local comparison when enough local peers have traffic, otherwise the whole category; never both for one rate
  return RATES.map(([key, label, over, of]) => {
    const you = rate(t.get(b.id), over, of, cfg), rates = (keep: (i: number) => boolean) => ids.filter((i) => i !== b.id && keep(i)).flatMap((i) => rate(t.get(i), over, of, cfg) ?? []);
    const pick = (scope: Scope, pe: number[], where: string): Base => {
      const k = rank(you, pe, cfg);
      return { key, label, you, ...k, scope: k.verdict ? scope : null, where: k.verdict ? where : null, peers: k.verdict ? pe.length : null, gap: k.verdict ? Math.round((you! - k.median!) * 1000) / 10 : null };
    };
    const here = pick("destination", rates((i) => local.has(i)), destName);
    return here.verdict ? here : pick("category", rates(() => true), "all destinations");
  });
}

// `prev` (optional) is the period before `r`: each row then says how the gap to the median moved, when both periods compared against the same group
export async function benchmarks(b: Biz, r: Range, prev?: Range, cfgIn?: Cfg): Promise<Row[]> {
  const cfg = cfgIn ?? (await benchmarkConfig()), dest = await db.destination.findUnique({ where: { id: b.destinationId }, select: { name: true } }), name = dest?.name ?? "your destination";
  const [now, before] = await Promise.all([compare(b, r, cfg, name), prev ? compare(b, prev, cfg, name) : Promise.resolve([] as Base[])]);
  return now.map((x) => { const p = before.find((y) => y.key === x.key); return { ...x, prevGap: p && p.scope === x.scope && p.gap !== null ? p.gap : null }; });
}

// "+1.0 points vs the median, was -2.0 last period"
const pts = (n: number) => `${n > 0 ? "+" : n < 0 ? "-" : ""}${Math.abs(n).toFixed(1)}`;
export const gapText = (r: Row) => (r.gap === null ? "" : `${pts(r.gap)} points vs the median${r.prevGap !== null ? `, was ${pts(r.prevGap)} last period` : ""}`);
