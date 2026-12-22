import { db } from "./db";

// Section 14: only these come from the browser. Enquiry, review and revenue events are written server-side as rows.
export const VIEW_TYPES = ["search_impression", "profile_view", "destination_view", "search_performed", "placement_impression"] as const;
export const CLICK_TYPES = ["call_click", "whatsapp_click", "directions_click", "website_click", "link_click", "placement_click"] as const; // link_click: server-side only, from /go/<code>
export const SAVE_TYPES = ["save", "unsave"] as const; // RANK-06: server-side save tracking for owner reports
const TYPES = new Set<string>([...VIEW_TYPES, ...CLICK_TYPES, ...SAVE_TYPES]);

import { istDay } from "./ist";
export { istDay };
export const isBot = (ua: string) => !ua || /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|curl|wget|python|node-fetch/i.test(ua);
export const device = (ua: string) => (/ipad|tablet/i.test(ua) ? "tablet" : /mobi|android|iphone/i.test(ua) ? "mobile" : "desktop");

// Views: once per session per target per IST day. Clicks: once per 30 s bucket per session.
// ponytail: fixed 30 s buckets, not a sliding window; two taps across a bucket edge count twice
export function dedupeKey(type: string, sid: string, target: string, now: number) {
  return CLICK_TYPES.includes(type as never) ? `${type}:${sid}:${target}:${Math.floor(now / 30_000)}` : `${type}:${sid}:${target}:${istDay(now)}`;
}

export type In = { type: string; businessId?: number; businessIds?: number[]; destinationId?: number; campaignId?: number; source?: string; props?: Record<string, string | number | boolean> };
type Who = { sid: string; ua: string; userId: number | null; isAdmin: boolean; teamOf: Set<number>; cmp?: Cmp | null };
type Cmp = { id: number; businessId: number };

// Returns how many rows were stored. Bots, admins and a business's own team are dropped (Section 14).
export async function record(events: In[], who: Who, now = Date.now()) {
  if (isBot(who.ua) || who.isAdmin) return 0;
  const rows = events.filter((e) => TYPES.has(e.type)).flatMap((e) => {
    // impressions arrive as one event with a list of cards; each card becomes its own row with its position
    const ids = e.businessIds ? e.businessIds.slice(0, 60) : [e.businessId];
    return ids.map((bid, i) => ({ ...e, businessId: bid, props: e.businessIds ? { ...e.props, position: i + 1 } : e.props }));
  }).filter((e) => !e.businessId || !who.teamOf.has(e.businessId));
  let n = 0;
  for (const e of rows) {
    // placements dedupe per slot, so a listing sponsored on two pages counts once on each (FEAT-09)
    const target = String(e.type === "link_click" ? `c${e.campaignId}` : `${e.businessId ?? e.destinationId ?? e.props?.q ?? "-"}${e.props?.slot ? `:${e.props.slot}` : ""}`).slice(0, 80);
    // TRK-03: events on the campaign's own business, within 30 days of the link click, carry the campaign
    const campaignId = e.campaignId ?? (who.cmp && e.businessId === who.cmp.businessId ? who.cmp.id : null);
    try {
      await db.event.create({
        data: {
          type: e.type, businessId: e.businessId ?? null, destinationId: e.destinationId ?? null, campaignId, day: istDay(now), sessionId: who.sid, userId: e.type === "search_performed" ? null : who.userId, // SRCH-15: searches carry no personal data
          device: device(who.ua), source: e.source?.slice(0, 40) ?? null, props: JSON.stringify(e.props ?? {}).slice(0, 500), dedupe: dedupeKey(e.type, who.sid, target, now),
        },
      });
      n++;
    } catch (err) {
      if ((err as { code?: string }).code !== "P2002") throw err; // P2002 = duplicate within the window: ignored by design
    }
  }
  return n;
}

// --- campaign attribution ------------------------------------------------------------------
// Cookie yk_cmp = "<campaignId>.<clickedAtMs>", set by /go/<code>. Last click wins.
export const CMP_COOKIE = "yk_cmp", CMP_DAYS = 30;
export async function attributed(v: string | undefined, now = Date.now()): Promise<Cmp | null> {
  const [id, at] = (v ?? "").split(".").map(Number);
  if (!id || !at || now - at > CMP_DAYS * 86400_000) return null;
  return db.campaign.findUnique({ where: { id }, select: { id: true, businessId: true } });
}

// --- reading -----------------------------------------------------------------------------
export const PERIODS = { today: 1, "7d": 7, "30d": 30, "90d": 90 } as const;
export type Period = keyof typeof PERIODS;
export const range = (days: number, endOffset = 0, now = Date.now()) =>
  ({ from: istDay(now - (endOffset + days - 1) * 86400_000), to: istDay(now - endOffset * 86400_000) });

// DASH-02: a period the owner picks, at most a year; null when the dates don't make sense
export function customRange(from?: string, to?: string) {
  const at = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? Date.parse(`${d}T12:00:00+05:30`) : NaN), a = at(from), z = at(to);
  const days = Math.round((z - a) / 86400_000) + 1;
  return days >= 1 && days <= 366 ? { from: from!, to: to!, days, prev: { from: istDay(a - days * 86400_000), to: istDay(a - 86400_000) } } : null;
}

export async function counts(businessId: number, r: { from: string; to: string }) {
  const g = await db.event.groupBy({ by: ["type"], where: { businessId, day: { gte: r.from, lte: r.to } }, _count: true });
  return Object.fromEntries(g.map((x) => [x.type, x._count])) as Record<string, number>;
}

// The numbers behind the Performance section, the CSV and the PDF (ANL-01..05, 07), so all three always agree
const CARDS = [["profile_view", "Profile views"], ["search_impression", "Search impressions"], ["whatsapp_click", "WhatsApp clicks"], ["call_click", "Phone clicks"], ["save", "Saves"], ["directions_click", "Direction clicks"], ["website_click", "Website clicks"]] as const;
const span = (r: { from: string; to: string }) => ({ gte: new Date(`${r.from}T00:00:00+05:30`), lte: new Date(`${r.to}T23:59:59.999+05:30`) });

export async function summary(businessId: number, period: Period, advanced: boolean, custom?: ReturnType<typeof customRange>) {
  const days = custom?.days ?? PERIODS[period], cur = custom ? { from: custom.from, to: custom.to } : range(days), prev = custom?.prev ?? range(days, days), b = businessId;
  const [c, p, enq, enqPrev, rev, revPrev, trend, sources] = await Promise.all([
    counts(b, cur), counts(b, prev),
    db.enquiry.count({ where: { businessId: b, createdAt: span(cur) } }), db.enquiry.count({ where: { businessId: b, createdAt: span(prev) } }),
    db.review.count({ where: { businessId: b, status: "published", createdAt: span(cur) } }), db.review.count({ where: { businessId: b, status: "published", createdAt: span(prev) } }),
    advanced ? db.event.groupBy({ by: ["day"], where: { businessId: b, type: "profile_view", day: { gte: custom ? cur.from : range(Math.max(days, 7)).from, lte: cur.to } }, _count: true }) : [],
    advanced ? db.enquiry.groupBy({ by: ["source"], where: { businessId: b, createdAt: span(cur) }, _count: true, orderBy: { _count: { source: "desc" } } }) : [],
  ]);
  const cards: [string, number, number][] = [...CARDS.map(([k, l]) => [l, c[k] ?? 0, p[k] ?? 0] as [string, number, number]), ["Enquiries", enq, enqPrev], ["Reviews", rev, revPrev]];
  // ANL-03: two separate figures, never merged: the business's own "booked" status (the conversion rate) and the travellers' own answers (ENQ-13)
  const booked = (r: typeof cur, w: object) => db.enquiry.count({ where: { businessId: b, createdAt: span(r), ...w } });
  const [bk, bkPrev, said, saidPrev] = await Promise.all([booked(cur, { status: "booked" }), booked(prev, { status: "booked" }), booked(cur, { outcome: "booked" }), booked(prev, { outcome: "booked" })]);
  cards.push([`Bookings you marked${enq ? ` · ${Math.round((bk / enq) * 100)}% of enquiries` : ""}`, bk, bkPrev], ["Bookings travellers confirmed", said, saidPrev]);
  // FEAT-09: shown once the listing has been in a sponsored slot
  if (c.placement_impression || p.placement_impression) cards.push(["Sponsored impressions", c.placement_impression ?? 0, p.placement_impression ?? 0], ["Sponsored clicks", c.placement_click ?? 0, p.placement_click ?? 0]);
  return { cur, prev, days, cards, enq, trend: trend.map((t) => [t.day, t._count] as [string, number]), sources: sources.map((s) => [s.source, s._count] as [string, number]) };
}
