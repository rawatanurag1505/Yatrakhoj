import { notifyOwner, notifyUsers } from "./inbox";
import type { User } from "@prisma/client";
import { digest } from "./auth";
import { db } from "./db";
import { limit } from "./limit";
import { deletePhotoFiles, processPhoto } from "./photos";
import { ownBusinesses } from "./session";

// ponytail: tiny word list; swap for a maintained Hindi/English list or a moderation API when volume grows
const PROFANITY = /\b(fuck\w*|shit\w*|bitch\w*|bastard|chutiya|madarchod|bhenchod|behenchod|gandu|harami)\b/i;

// what marks any visitor's text (review or comment) for a moderator
export function spamReason(text: string): string | null {
  if (PROFANITY.test(text)) return "profanity";
  if (/\d{10}/.test(text.replace(/[\s()+.-]/g, ""))) return "phone number";
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|in|net|org|co)\b/i.test(text)) return "link";
  return null;
}

// REV-08: why a review must wait for a moderator, or null to publish straight away
export function holdReason(text: string, reviewsByUserLastHour: number): string | null {
  const spam = spamReason(text);
  if (spam) return spam;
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

// Removes a review for good, with its photos, and takes it out of the rating. The caller checks who may.
export async function removeReview(id: number) {
  const r = await db.review.findUnique({ where: { id } });
  if (!r) return null;
  await db.review.delete({ where: { id } });
  await Promise.all(r.photos.split(",").filter(Boolean).map(deletePhotoFiles));
  await recomputeRating(r.businessId);
  return r;
}

const EDIT_DAYS = 30;

// Writes or edits one traveller's review of a business. The rules for it live here.
// Returns the message to show; `error` means nothing was saved.
export async function postReview(user: User, o: { slug: string; rating: number; text: string; get: (k: string) => unknown; files: File[]; ip: string; ua: string; hold?: string | null }) {
  const { slug, rating, text, files } = o;
  const fail = (error: string) => ({ error } as const);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail("Choose a star rating.");
  if (text.length < 20 || text.length > 1500) return fail("Reviews must be 20 to 1,500 characters.");

  const b = await db.business.findFirst({ where: { slug, status: "approved" }, include: { category: true } });
  if (!b) return fail("Business not found.");
  // REV-10: owners can't review their own business, by account link or by phone number
  const isStaff = await db.businessStaff.findFirst({ where: { businessId: b.id, userId: user.id, pending: false } });
  if (b.ownerId === user.id || isStaff || b.whatsapp === "91" + user.mobile || b.phone === "+91" + user.mobile) return fail("You can't review your own business.");

  const existing = await db.review.findUnique({ where: { businessId_userId: { businessId: b.id, userId: user.id } } });
  if (existing && Date.now() - existing.createdAt.getTime() > EDIT_DAYS * 86400_000) return fail("Reviews can only be edited for 30 days.");

  const lastHour = await db.review.count({ where: { userId: user.id, updatedAt: { gt: new Date(Date.now() - 3600_000) }, NOT: { businessId: b.id } } });
  // REV-03: new uploads replace the old set; no upload keeps what was there
  if (files.length > MAX_REVIEW_PHOTOS) return fail(`Up to ${MAX_REVIEW_PHOTOS} photos per review.`);
  const added: string[] = [];
  for (const f of files) {
    try { added.push(await processPhoto(Buffer.from(await f.arrayBuffer()))); }
    catch (e) { await Promise.all(added.map(deletePhotoFiles)); return fail(`${f.name}: ${(e as Error).message}`); }
  }
  // ponytail: every review with new photos waits for a moderator; add automated image safety (MEDIA-12) to skip this
  const reason = holdReason(text, lastHour) ?? (added.length ? "has photos" : null) ?? o.hold
    // an edit never publishes what a moderator is holding or has rejected
    ?? (existing && existing.status !== "published" ? "edited while held" : null);
  const verified = !!user.mobileVerifiedAt && !!(await db.enquiry.findFirst({ where: { businessId: b.id, mobile: user.mobile } }));
  const aspects = JSON.stringify(parseAspects(b.category.groupName, o.get));
  // REV-15 groundwork
  const ipHash = o.ip ? digest(`ip:${o.ip}`) : null, uaHash = o.ua ? digest(`ua:${o.ua}`) : null;
  const data = { rating, text, verified, aspects, ipHash, uaHash, status: reason ? "pending" : "published", holdReason: reason, ...(added.length && { photos: added.join(",") }) };
  await db.review.upsert({ where: { businessId_userId: { businessId: b.id, userId: user.id } }, create: { businessId: b.id, userId: user.id, ...data }, update: data });
  if (added.length && existing?.photos) await Promise.all(existing.photos.split(",").map(deletePhotoFiles));
  await recomputeRating(b.id); // an edit that goes back to moderation drops out of the average
  if (!reason && !existing) await notifyOwner(b.id, `New ${rating}-star review of ${b.name}.`, `/business/${b.slug}#reviews`, "reviews");
  return { message: reason ? "Thanks! Your review will appear after a quick check." : "Thanks! Your review is live.", published: !reason, slug } as const;
}

// REV-06: owner, admin, or staff with the reviews permission can reply; one reply, editable, empty removes it. False when it isn't theirs.
export async function replyToReview(user: User, reviewId: number, reply: string) {
  const text = reply.trim().slice(0, 1000) || null;
  const old = await db.review.findFirst({ where: { id: reviewId, business: ownBusinesses(user, "reviews") }, include: { business: { select: { name: true, slug: true } } } });
  if (!old) return false;
  await db.review.update({ where: { id: reviewId }, data: { reply: text } });
  if (text && !old.reply) await notifyUsers([old.userId], `${old.business.name} replied to your review.`, `/business/${old.business.slug}#reviews`);
  return true;
}

export const REVIEW_REASONS = ["Fake or not genuine", "Offensive language", "Spam or advertising", "About another business", "Something else"];
export async function reportReviewBy(userId: number, reviewId: number, why: string) {
  if (!REVIEW_REASONS.includes(why)) return "Choose a reason.";
  const r = await db.review.findFirst({ where: { id: reviewId, status: "published", userId: { not: userId } } });
  if (!r) return "That review isn't available.";
  const thanks = "Thanks, our team will take a look.";
  if (!(await limit(`review-report:${userId}:${reviewId}`, 1, 30 * 86400_000))) return thanks;
  if (!(await limit(`review-report:${userId}`, 5, 86400_000))) return "You've sent several reports today. Please contact us instead.";
  await db.review.update({ where: { id: r.id }, data: { reports: { increment: 1 }, reportNote: [...new Set([...r.reportNote.split(", ").filter(Boolean), why])].join(", ") } });
  return thanks;
}
