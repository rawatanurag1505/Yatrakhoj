import { db } from "./db";

// ponytail: tiny word list; swap for a maintained Hindi/English list or a moderation API when volume grows
const PROFANITY = /\b(fuck\w*|shit\w*|bitch\w*|bastard|chutiya|madarchod|bhenchod|behenchod|gandu|harami)\b/i;

// REV-08: why a review must wait for a moderator, or null to publish straight away
export function holdReason(text: string, reviewsByUserLastHour: number): string | null {
  if (PROFANITY.test(text)) return "profanity";
  if (/\d{10}/.test(text.replace(/[\s()+.-]/g, ""))) return "phone number";
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|in|net|org|co)\b/i.test(text)) return "link";
  if (text.trim().length < 50) return "very short";
  if (reviewsByUserLastHour >= 3) return "burst";
  return null;
}

// REV-01: optional sub-ratings, only the ones that make sense for the category (no Cleanliness for a taxi)
const ALL = ["Service", "Cleanliness", "Value", "Location", "Hospitality"];
const BY_GROUP: Record<string, string[]> = { Stay: ALL, Food: ["Service", "Cleanliness", "Value", "Hospitality"], Transport: ["Service", "Value", "Hospitality"], Travel: ["Service", "Value", "Hospitality"] };
export const aspectsFor = (group: string) => BY_GROUP[group] ?? ["Service", "Value"];

// keeps only allowed aspects with whole-star values 1-5; anything else in the form is dropped
export const parseAspects = (group: string, get: (k: string) => unknown) =>
  Object.fromEntries(aspectsFor(group).map((a) => [a, Number(get(`aspect_${a}`))] as const).filter(([, n]) => Number.isInteger(n) && n >= 1 && n <= 5));

export const MAX_REVIEW_PHOTOS = 5;

// REV-09: rating and count only ever come from published reviews
export async function recomputeRating(businessId: number) {
  const a = await db.review.aggregate({ where: { businessId, status: "published" }, _avg: { rating: true }, _count: true });
  await db.business.update({ where: { id: businessId }, data: { rating: a._avg.rating ?? 0, reviewCount: a._count } });
}
