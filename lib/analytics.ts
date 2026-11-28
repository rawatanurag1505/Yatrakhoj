import { db } from "./db";

// Section 14: only these come from the browser. Enquiry, review and revenue events are written server-side as rows.
export const VIEW_TYPES = ["search_impression", "profile_view", "destination_view", "search_performed", "placement_impression"] as const;
export const CLICK_TYPES = ["call_click", "whatsapp_click", "directions_click", "website_click", "link_click", "placement_click"] as const; // link_click: server-side only, from /go/<code>
const TYPES = new Set<string>([...VIEW_TYPES, ...CLICK_TYPES]);

const IST = 330 * 60_000;
export const istDay = (t: number | Date) => new Date(+t + IST).toISOString().slice(0, 10);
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
          type: e.type, businessId: e.businessId ?? null, destinationId: e.destinationId ?? null, campaignId, day: istDay(now), sessionId: who.sid, userId: who.userId,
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

export async function counts(businessId: number, r: { from: string; to: string }) {
  const g = await db.event.groupBy({ by: ["type"], where: { businessId, day: { gte: r.from, lte: r.to } }, _count: true });
  return Object.fromEntries(g.map((x) => [x.type, x._count])) as Record<string, number>;
}
