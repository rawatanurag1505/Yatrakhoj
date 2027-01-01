// NOT-04: web push. Keys: npx web-push generate-vapid-keys. Without them push is off and subscribing is hidden.
import * as webpush from "web-push";
import { db } from "./db";

export const pushReady = () => !!(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

// The server posts to whatever address a browser hands us, so only the browser makers' push services are accepted
const PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*notify\.windows\.com)$/;
export function isPushService(endpoint: string) {
  try { const u = new URL(endpoint); return u.protocol === "https:" && !u.port && PUSH_HOSTS.test(u.hostname); } catch { return false; }
}

export type PushMsg = { title: string; body: string; url?: string };

// Sends to every browser the user subscribed. Gone subscriptions (404/410) are deleted. Throws if nothing could be sent.
export async function sendPush(userId: number, msg: PushMsg): Promise<string> {
  if (!pushReady()) {
    if (process.env.NODE_ENV === "production") throw new Error("VAPID keys are not set");
    console.log(`[dev push] user ${userId}: ${msg.title} - ${msg.body}`);
    return "dev";
  }
  webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? `mailto:admin@${new URL(process.env.SITE_URL ?? "http://localhost:3000").hostname}`, process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  const subs = await db.pushSub.findMany({ where: { userId, platform: "web" } }); // native app tokens (Phase 3) need FCM/APNs, not web-push
  if (!subs.length) throw new Error("no subscription");
  let ok = 0, last = "";
  for (const s of subs) {
    if (!isPushService(s.endpoint)) { await db.pushSub.delete({ where: { id: s.id } }); continue; } // saved before the list existed
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 86400, timeout: 10_000 });
      ok++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.pushSub.delete({ where: { id: s.id } });
      last = `push ${code ?? (e as Error).message}`;
    }
  }
  if (!ok) throw new Error(last);
  return `${ok}`;
}
