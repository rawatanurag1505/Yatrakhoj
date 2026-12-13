// NOT-01/03/04/05/06/08/09: one place that decides whether a message may go, sends it, and logs it.
import { db } from "./db";
import { istDate } from "./ist";
import { sendEmail } from "./email";
import { sendPush, type PushMsg } from "./push";
import { sendWhatsApp, type WaTemplate } from "./whatsapp";

export type Channel = "whatsapp" | "push" | "email";
// alerts = messages about your own business (new enquiry, renewal); marketing = offers and broadcasts
// summary = the weekly performance email (ANL-07)
export type Purpose = "alerts" | "marketing" | "summary";

const DAY = 86400_000;
export const MARKETING_CAP_PER_WEEK = 1; // NOT-06
export const quietHours = (now = new Date()) => { const h = istDate(now).getUTCHours(); return h >= 21 || h < 8; }; // NOT-08, IST

export const hasOptIn = async (mobile: string, channel: Channel, purpose: Purpose) =>
  !!(await db.optIn.findUnique({ where: { mobile_channel_purpose: { mobile, channel, purpose } } }));

export type Msg = { mobile: string; channel: Channel; purpose: Purpose; event: string; dedupe: string; broadcastId?: number;
  wa?: { template: WaTemplate; vars: (string | number)[] }; push?: PushMsg; email?: { subject: string; text: string } };

// "skipped" = not allowed or already sent; "failed" = tried and the provider refused. Never throws.
export async function notify(m: Msg, now = new Date()): Promise<"sent" | "skipped" | "failed"> {
  const row = (status: string, error?: string, externalId?: string) => ({ mobile: m.mobile, channel: m.channel, purpose: m.purpose, event: m.event, dedupe: m.dedupe, broadcastId: m.broadcastId ?? null, status, error: error ?? null, externalId: externalId ?? null });
  const skip = async (why: string) => { await db.notification.upsert({ where: { dedupe: m.dedupe }, update: {}, create: row("skipped", why) }); return "skipped" as const; };

  if (await db.notification.findFirst({ where: { dedupe: m.dedupe, status: { in: ["sent", "delivered"] } } })) return "skipped"; // NOT-06 de-dupe
  // NOT-05: consent first; the exception is email about your own business, which is transactional and only goes to a confirmed address
  if (!(m.channel === "email" && m.purpose === "alerts") && !(await hasOptIn(m.mobile, m.channel, m.purpose))) return skip("no opt-in");
  if (m.purpose === "marketing") {
    if (quietHours(now)) return skip("quiet hours");
    const recent = await db.notification.count({ where: { mobile: m.mobile, channel: m.channel, purpose: "marketing", status: { in: ["sent", "delivered"] }, createdAt: { gt: new Date(now.getTime() - 7 * DAY) } } });
    if (recent >= MARKETING_CAP_PER_WEEK) return skip("weekly cap");
  }
  try {
    let id: string;
    if (m.channel === "whatsapp") {
      if (!m.wa) return skip("no whatsapp content");
      id = await sendWhatsApp(m.mobile, m.wa.template, ...m.wa.vars);
    } else if (m.channel === "email") {
      const u = await db.user.findUnique({ where: { mobile: m.mobile } });
      if (!u?.email || !u.emailVerifiedAt || !m.email) return skip("no verified email");
      id = await sendEmail(u.email, m.email.subject, m.email.text);
    } else {
      const u = await db.user.findUnique({ where: { mobile: m.mobile } });
      if (!u || !m.push) return skip("no push target");
      id = await sendPush(u.id, m.push);
    }
    await db.notification.upsert({ where: { dedupe: m.dedupe }, update: { status: "sent", error: null, externalId: id }, create: row("sent", undefined, id) });
    return "sent";
  } catch (e) {
    await db.notification.upsert({ where: { dedupe: m.dedupe }, update: { status: "failed", error: (e as Error).message.slice(0, 200) }, create: row("failed", (e as Error).message.slice(0, 200)) });
    return "failed"; // a failed row is retried by the next call with the same dedupe key (the broadcast "resend failed" button)
  }
}

// Alerts about one business go to its owner: WhatsApp and push if they opted in, email if their address is confirmed.
// `text` replaces the push body in the email when the email should carry more detail.
export async function alertOwner(businessId: number, event: string, key: string, wa: NonNullable<Msg["wa"]> | undefined, push: PushMsg, text?: string) {
  const b = await db.business.findUnique({ where: { id: businessId }, include: { owner: true } });
  if (!b?.owner) return;
  const email = { subject: `YatraKhoj: ${push.title}`, text: `${text ?? push.body}\n\n${process.env.SITE_URL ?? "http://localhost:3000"}${push.url ?? ""}` };
  for (const channel of ["whatsapp", "push", "email"] as const) {
    if ((channel === "whatsapp" && !wa) || (channel === "email" && !(b.owner.email && b.owner.emailVerifiedAt))) continue;
    await notify({ mobile: b.owner.mobile, channel, purpose: "alerts", event, dedupe: `${event}:${key}:${channel}`, wa, push, email });
  }
}

// --- NOT-09: who a broadcast can reach. Opt-in is checked per person when sending, so these are only candidates. ---
export const SEGMENTS: Record<string, string> = { owners: "All business owners", expiring30: "Owners whose plan expires within 30 days" };
export async function segmentMobiles(segment: string, now = new Date()): Promise<string[]> {
  let mobiles: string[] = [];
  if (segment === "owners") {
    mobiles = (await db.business.findMany({ where: { status: "approved", owner: { isNot: null } }, select: { owner: { select: { mobile: true } } } })).map((b) => b.owner!.mobile);
  } else if (segment === "expiring30") {
    mobiles = (await db.business.findMany({ where: { plan: { not: "free" }, planExpiresAt: { gt: now, lt: new Date(now.getTime() + 30 * DAY) }, owner: { isNot: null } }, select: { owner: { select: { mobile: true } } } })).map((b) => b.owner!.mobile);
  } else if (segment.startsWith("travellers:")) { // travellers who sent an enquiry in this destination
    mobiles = (await db.enquiry.findMany({ where: { business: { destination: { slug: segment.slice(11) } } }, select: { mobile: true }, distinct: ["mobile"] })).map((e) => e.mobile);
  }
  return [...new Set(mobiles)];
}
