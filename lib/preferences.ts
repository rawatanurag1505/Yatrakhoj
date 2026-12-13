import { z } from "zod";
import type { User } from "@prisma/client";
import { otpOn } from "./auth";
import { db } from "./db";
import { confirmLink, sendEmail } from "./email";
import { pushReady } from "./push";

// A signed-in user's notification choices (NOT-05, ANL-07) and push devices (NOT-04).
// Opt-ins are recorded against the user's own OTP-verified mobile; removing the row is the opt-out.
export const OPT_KEYS = ["whatsapp:alerts", "whatsapp:marketing", "push:alerts", "push:marketing"] as const;
export type OptKey = (typeof OPT_KEYS)[number];

export async function getPrefs(u: User) {
  const rows = await db.optIn.findMany({ where: { mobile: u.mobile } });
  const on = new Set(rows.map((o) => `${o.channel}:${o.purpose}`));
  return {
    preferences: Object.fromEntries(OPT_KEYS.map((k) => [k, on.has(k)])) as Record<OptKey, boolean>,
    email: { address: u.email, confirmed: !!u.emailVerifiedAt, weeklySummary: on.has("email:summary") },
    push: { available: pushReady(), devices: await db.pushSub.count({ where: { userId: u.id } }) },
  };
}

// Sets each given key on or off; keys not given stay as they are
export async function savePrefs(u: User, choice: Partial<Record<OptKey, boolean>>) {
  for (const key of OPT_KEYS) {
    if (choice[key] === undefined) continue;
    const [channel, purpose] = key.split(":");
    if (choice[key]) await db.optIn.upsert({ where: { mobile_channel_purpose: { mobile: u.mobile, channel, purpose } }, update: {}, create: { mobile: u.mobile, channel, purpose, source: "dashboard" } });
    else await db.optIn.deleteMany({ where: { mobile: u.mobile, channel, purpose } });
  }
}

// ANL-07: the weekly summary goes to a verified email. A new address gets a confirmation link and receives nothing until it is clicked. Empty removes the address.
export async function saveEmailPref(u: User, raw: string, summary: boolean): Promise<{ ok: boolean; message: string }> {
  raw = raw.trim().toLowerCase();
  const email = raw ? z.email().max(120).safeParse(raw).data : null;
  if (raw && !email) return { ok: false, message: "That email address doesn't look right." };
  const same = email === u.email;
  // with codes off there is no other way back in, and no mail provider to confirm through, so the address counts at once
  const trusted = !otpOn();
  if (!same) await db.user.update({ where: { id: u.id }, data: { email, emailVerifiedAt: trusted && email ? new Date() : null } });
  const where = { mobile_channel_purpose: { mobile: u.mobile, channel: "email", purpose: "summary" } };
  if (email && summary) await db.optIn.upsert({ where, update: {}, create: { mobile: u.mobile, channel: "email", purpose: "summary", source: "dashboard" } });
  else await db.optIn.deleteMany({ where: { mobile: u.mobile, channel: "email", purpose: "summary" } });
  if (email && !trusted && !(same && u.emailVerifiedAt)) {
    try {
      await sendEmail(email, "Confirm your email for YatraKhoj", `Open this link to confirm ${email} on YatraKhoj:\n\n${confirmLink(u.id, email)}\n\nIf this wasn't you, ignore this email.`);
      return { ok: true, message: `Saved. We sent a confirmation link to ${email}; open it to confirm the address.` };
    } catch { return { ok: true, message: "Saved, but we couldn't send the confirmation email. Try again in a moment." }; }
  }
  return { ok: true, message: "Saved." };
}

// A browser (web push: endpoint and keys) or a phone app (platform and its FCM/APNs token, kept in `endpoint`; sending to those isn't built yet)
const Web = z.object({ endpoint: z.url().max(600), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) });
const Native = z.object({ platform: z.enum(["android", "ios"]), token: z.string().min(10).max(600) });
export function parsePushSub(raw: unknown) {
  const w = Web.safeParse(raw), n = Native.safeParse(raw);
  return w.success ? { platform: "web", endpoint: w.data.endpoint, p256dh: w.data.keys.p256dh, auth: w.data.keys.auth } : n.success ? { platform: n.data.platform, endpoint: n.data.token, p256dh: "", auth: "" } : null;
}
export async function savePushSub(u: User, raw: unknown) {
  const s = parsePushSub(raw);
  if (!s) return false;
  await db.pushSub.upsert({ where: { endpoint: s.endpoint }, update: { userId: u.id, platform: s.platform, p256dh: s.p256dh, auth: s.auth }, create: { userId: u.id, ...s } });
  return true;
}
export const dropPushSub = async (u: User, endpoint: string) => (await db.pushSub.deleteMany({ where: { endpoint, userId: u.id } })).count > 0;
