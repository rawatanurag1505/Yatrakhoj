import { headers } from "next/headers";
import { digest } from "./auth";
import { db } from "./db";

// At most `max` uses of a key inside the window; counts this use when it is allowed.
// The use is recorded before counting, so a parallel burst can't all read the same low count.
export async function limit(key: string, max: number, windowMs: number) {
  const since = new Date(Date.now() - windowMs);
  const hit = await db.hit.create({ data: { key } });
  if ((await db.hit.count({ where: { key, at: { gt: since } } })) <= max) return true;
  await db.hit.deleteMany({ where: { id: hit.id } }); // refused uses don't extend the window
  return false;
}

// One connection usually owns a whole IPv6 /64, so that is what gets counted.
export function ipBucket(ip: string) {
  const v4 = ip.match(/^::ffff:([\d.]+)$/i)?.[1];
  if (v4 || !ip.includes(":")) return v4 ?? ip;
  const [head, tail] = ip.split("::"), h = head ? head.split(":") : [], t = tail ? tail.split(":") : [];
  const groups = tail === undefined ? h : [...h, ...Array<string>(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t];
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":");
}

// Ten tries per address and account, so a stranger can't lock the owner out from elsewhere; fifty per account whatever the address.
export async function passwordAllowed(ip: string, email: string) {
  const who = `pw:${digest(email)}`;
  if (ip && !((await limit(`pw-ip:${digest(ip)}`, 30, 3600_000)) && (await limit(`${who}:${digest(ip)}`, 10, 3600_000)))) return false;
  return limit(who, ip ? 50 : 10, 3600_000);
}

// Clicks feed search ranking: five of a kind on one listing a day is plenty from one address.
export const clickAllowed = async (ip: string, type: string, businessId?: number) =>
  !ip || !(type === "call_click" || type === "whatsapp_click") || limit(`ev:${digest(`${ip}|${type}|${businessId}`)}`, 5, 86400_000);

// Production sits behind a Cloudflare tunnel, which sets cf-connecting-ip itself; the other headers can be typed by the visitor.
// ponytail: safe only while the app listens on 127.0.0.1. Without Cloudflare, a proxy in front must overwrite these headers.
export async function clientIp() {
  const h = await headers();
  return ipBucket(h.get("cf-connecting-ip") ?? h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "");
}
