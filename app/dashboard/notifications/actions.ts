"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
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
