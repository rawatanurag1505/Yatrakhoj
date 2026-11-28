"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { confirmLink, sendEmail } from "@/lib/email";
import { requireUser } from "@/lib/session";

const CHANNELS = ["whatsapp", "push"] as const, PURPOSES = ["alerts", "marketing"] as const;

// NOT-05: each ticked box is a recorded opt-in for this user's own (OTP-verified) mobile; unticked removes it
export async function savePrefs(f: FormData) {
  const u = await requireUser("/dashboard/notifications");
  for (const channel of CHANNELS) for (const purpose of PURPOSES) {
    const where = { mobile_channel_purpose: { mobile: u.mobile, channel, purpose } };
    if (f.get(`${channel}:${purpose}`) === "on") await db.optIn.upsert({ where, update: {}, create: { mobile: u.mobile, channel, purpose, source: "dashboard" } });
    else await db.optIn.deleteMany({ where: { mobile: u.mobile, channel, purpose } });
  }
  revalidatePath("/dashboard/notifications");
}

const Sub = z.object({ endpoint: z.url().max(600), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) });
export async function savePushSub(raw: unknown) {
  const u = await requireUser("/dashboard/notifications"), s = Sub.parse(raw);
  await db.pushSub.upsert({ where: { endpoint: s.endpoint }, update: { userId: u.id }, create: { userId: u.id, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth } });
}
export async function dropPushSub(endpoint: string) {
  const u = await requireUser("/dashboard/notifications");
  await db.pushSub.deleteMany({ where: { endpoint, userId: u.id } });
}

// ANL-07: the weekly summary goes to a verified email. A new address gets a confirmation link and receives nothing until it is clicked.
export async function saveEmail(f: FormData) {
  const u = await requireUser("/dashboard/notifications"), raw = String(f.get("email") ?? "").trim().toLowerCase();
  const email = raw ? z.email().max(120).safeParse(raw).data : null;
  if (raw && !email) return redirect("/dashboard/notifications?msg=" + encodeURIComponent("That email address doesn't look right."));
  const same = email === u.email;
  if (!same) await db.user.update({ where: { id: u.id }, data: { email, emailVerifiedAt: null } });
  const where = { mobile_channel_purpose: { mobile: u.mobile, channel: "email", purpose: "summary" } };
  if (email && f.get("summary") === "on") await db.optIn.upsert({ where, update: {}, create: { mobile: u.mobile, channel: "email", purpose: "summary", source: "dashboard" } });
  else await db.optIn.deleteMany({ where: { mobile: u.mobile, channel: "email", purpose: "summary" } });
  let msg = "Saved.";
  if (email && !(same && u.emailVerifiedAt)) {
    try { await sendEmail(email, "Confirm your email for YatraKhoj", `Open this link to confirm ${email} for your weekly YatraKhoj summary:

${confirmLink(u.id, email)}

If this wasn't you, ignore this email.`); msg = `Saved. We sent a confirmation link to ${email}; the summary starts once you open it.`; }
    catch { msg = "Saved, but we couldn't send the confirmation email. Try again in a moment."; }
  }
  redirect("/dashboard/notifications?msg=" + encodeURIComponent(msg));
}
