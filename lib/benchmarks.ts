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
export type Row = { key: string; label: string; you: number | null; median: number | null; ahead: number | null; verdict: Verdict | null };

const rate = (t: Record<string, number> | undefined, over: string, of: string) => ((t?.[over] ?? 0) >= MIN_BASE ? (t![of] ?? 0) / t![over] : null);

// Pure part: where `you` sits among `peers`' rates. Null until there are enough peers.
export function rank(you: number | null, peers: number[]): Pick<Row, "median" | "ahead" | "verdict"> {
  if (you === null || peers.length < MIN_PEERS) return { median: null, ahead: null, verdict: null };
  const s = [...peers].sort((a, b) => a - b), mid = s.length >> 1, median = s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  const verdict = you > median * (1 + BAND) ? "above" : you < median * (1 - BAND) ? "below" : "in line";
  return { median, ahead: Math.round((peers.filter((p) => p < you).length / peers.length) * 100), verdict };
}

export async function benchmarks(b: { id: number; categoryId: number }, r: { from: string; to: string }): Promise<Row[]> {
  const ids = (await db.business.findMany({ where: { categoryId: b.categoryId, status: "approved" }, select: { id: true } })).map((x) => x.id);
  if (!ids.includes(b.id)) ids.push(b.id);
  const [ev, enq] = await Promise.all([
    db.event.groupBy({ by: ["businessId", "type"], where: { businessId: { in: ids }, day: { gte: r.from, lte: r.to }, type: { in: ["search_impression", "profile_view", "whatsapp_click"] } }, _count: true }),
    db.enquiry.groupBy({ by: ["businessId"], where: { businessId: { in: ids }, createdAt: { gte: new Date(`${r.from}T00:00:00+05:30`), lte: new Date(`${r.to}T23:59:59.999+05:30`) } }, _count: true }),
  ]);
  const t = new Map<number, Record<string, number>>(ids.map((i) => [i, {}]));
  for (const e of ev) t.get(e.businessId!)![e.type] = e._count;
  for (const e of enq) t.get(e.businessId)!.enquiry = e._count;
  return RATES.map(([key, label, over, of]) => ({
    key, label, you: rate(t.get(b.id), over, of),
    ...rank(rate(t.get(b.id), over, of), ids.filter((i) => i !== b.id).flatMap((i) => rate(t.get(i), over, of) ?? [])),
  }));
}
