import { db } from "./db";
import { FAQ_LIMIT } from "./details";
import { PHOTO_LIMIT } from "./photos";
import { VIDEO_LIMIT } from "./videos";

// PAY-01 / MEDIA-03: what a plan allows. An admin's number on the plan wins over the built-in one.
export async function planLimits(plan: string) {
  const p = await db.plan.findUnique({ where: { key: plan }, select: { photos: true, videos: true, faqs: true } });
  return { photos: p?.photos ?? PHOTO_LIMIT[plan] ?? 0, videos: p?.videos ?? VIDEO_LIMIT[plan] ?? 0, faqs: p?.faqs ?? FAQ_LIMIT[plan] ?? FAQ_LIMIT.free };
}
