import { headers } from "next/headers";
import { db } from "./db";

// At most `max` uses of a key inside the window; counts this use when it is allowed.
// ponytail: count then insert, so a burst can overshoot by a few; move to Redis or a counter row if abuse gets that precise.
export async function limit(key: string, max: number, windowMs: number) {
  const since = new Date(Date.now() - windowMs);
  if ((await db.hit.count({ where: { key, at: { gt: since } } })) >= max) return false;
  await db.hit.create({ data: { key } });
  return true;
}

// ponytail: trusts x-real-ip / the last x-forwarded-for hop, i.e. assumes one reverse proxy in front
export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "";
}
