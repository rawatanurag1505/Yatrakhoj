// ANL-06: anonymised category benchmarks. A listing's own conversion rates against the median of other approved listings in
// the same category over the same period. Peers are never named or counted individually, and a benchmark is only shown when
// enough peers have enough traffic that neither the median nor "ahead of N%" can be traced back to one business.
import { db } from "./db";

export const MIN_PEERS = 5, MIN_BASE = 20, BAND = 0.1; // a rate needs 20+ in its denominator; within 10% of the median counts as "in line"

const RATES = [
  ["search_to_view", "Search impression to profile view", "search_impression", "profile_view"],
  ["view_to_whatsapp", "Profile view to WhatsApp click", "profile_view", "whatsapp_click"],
  ["view_to_enquiry", "Profile view to enquiry", "profile_view", "enquiry"],
] as const;

export const fmtRate = (n: number) => `${(n * 100).toFixed(n < 0.1 ? 1 : 0)}%`;

export type Verdict = "above" | "in line" | "below";
// destination = peers in the same destination; category = the whole category, used when too few local peers have traffic
export type Scope = "destination" | "category";
export type Row = { key: string; label: string; you: number | null; median: number | null; ahead: number | null; verdict: Verdict | null; scope: Scope | null; where: string | null }; // where: the destination's name, or "all destinations"

const rate = (t: Record<string, number> | undefined, over: string, of: string) => ((t?.[over] ?? 0) >= MIN_BASE ? (t![of] ?? 0) / t![over] : null);

// Pure part: where `you` sits among `peers`' rates. Null until there are enough peers.
export function rank(you: number | null, peers: number[]): Pick<Row, "median" | "ahead" | "verdict"> {
  if (you === null || peers.length < MIN_PEERS) return { median: null, ahead: null, verdict: null };
  const s = [...peers].sort((a, b) => a - b), mid = s.length >> 1, median = s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  const verdict = you > median * (1 + BAND) ? "above" : you < median * (1 - BAND) ? "below" : "in line";
  return { median, ahead: Math.round((peers.filter((p) => p < you).length / peers.length) * 100), verdict };
}

export async function benchmarks(b: { id: number; categoryId: number; destinationId: number }, r: { from: string; to: string }): Promise<Row[]> {
  const here_ = await db.destination.findUnique({ where: { id: b.destinationId }, select: { name: true } });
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
    const you = rate(t.get(b.id), over, of), rates = (keep: (i: number) => boolean) => ids.filter((i) => i !== b.id && keep(i)).flatMap((i) => rate(t.get(i), over, of) ?? []);
    const here = rank(you, rates((i) => local.has(i)));
    if (here.verdict) return { key, label, you, ...here, scope: "destination" as const, where: here_?.name ?? "your destination" };
    const all = rank(you, rates(() => true));
    return { key, label, you, ...all, scope: all.verdict ? ("category" as const) : null, where: all.verdict ? "all destinations" : null };
  });
}
