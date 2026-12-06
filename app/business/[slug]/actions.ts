"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { digest } from "@/lib/auth";
import { getLang } from "@/lib/lang";
import { localize } from "@/lib/langurl";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { deletePhotoFiles, processPhoto } from "@/lib/photos";
import { holdReason, MAX_REVIEW_PHOTOS, parseAspects, recomputeRating } from "@/lib/reviews";
import { currentUser, ownBusinesses } from "@/lib/session";

const EDIT_DAYS = 30;
// stays on /hi/... when the review was written there
const back = async (slug: string, msg: string): Promise<never> => redirect(localize(await getLang(), `/business/${slug}?msg=${encodeURIComponent(msg)}#reviews`));

export async function submitReview(fd: FormData) {
  const slug = String(fd.get("slug"));
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/business/${slug}#reviews`)}`); // AUTH-05
  const rating = Number(fd.get("rating")), text = String(fd.get("text") ?? "").trim();
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) await back(slug, "Choose a star rating.");
  if (text.length < 20 || text.length > 1500) await back(slug, "Reviews must be 20 to 1,500 characters.");

  const b = await db.business.findFirst({ where: { slug, status: "approved" }, include: { category: true } });
  if (!b) return back(slug, "Business not found.");
  // REV-10: owners can't review their own business, by account link or by phone number
  const isStaff = await db.businessStaff.findUnique({ where: { businessId_userId: { businessId: b.id, userId: user.id } } });
  if (b.ownerId === user.id || isStaff || b.whatsapp === "91" + user.mobile || b.phone === "+91" + user.mobile) await back(slug, "You can't review your own business.");

  const existing = await db.review.findUnique({ where: { businessId_userId: { businessId: b.id, userId: user.id } } });
  if (existing && Date.now() - existing.createdAt.getTime() > EDIT_DAYS * 86400_000) await back(slug, "Reviews can only be edited for 30 days.");

  const lastHour = await db.review.count({ where: { userId: user.id, updatedAt: { gt: new Date(Date.now() - 3600_000) }, NOT: { businessId: b.id } } });
  // REV-03: new uploads replace the old set; no upload keeps what was there
  const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > MAX_REVIEW_PHOTOS) await back(slug, `Up to ${MAX_REVIEW_PHOTOS} photos per review.`);
  const added: string[] = [];
  for (const f of files) {
    try { added.push(await processPhoto(Buffer.from(await f.arrayBuffer()))); }
    catch (e) { await Promise.all(added.map(deletePhotoFiles)); await back(slug, `${f.name}: ${(e as Error).message}`); }
  }
  // ponytail: every review with new photos waits for a moderator; add automated image safety (MEDIA-12) to skip this
  const reason = holdReason(text, lastHour) ?? (added.length ? "has photos" : null);
  const verified = !!(await db.enquiry.findFirst({ where: { businessId: b.id, mobile: user.mobile } }));
  const aspects = JSON.stringify(parseAspects(b.category.groupName, (k) => fd.get(k)));
  // REV-15 groundwork. ponytail: trusts x-real-ip / the last x-forwarded-for hop, i.e. assumes one reverse proxy in front
  const h = await headers(), ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "";
  const ipHash = ip ? digest(`ip:${ip}`) : null, uaHash = h.get("user-agent") ? digest(`ua:${h.get("user-agent")}`) : null;
  const data = { rating, text, verified, aspects, ipHash, uaHash, status: reason ? "pending" : "published", holdReason: reason, reports: 0, ...(added.length && { photos: added.join(",") }) };
  await db.review.upsert({ where: { businessId_userId: { businessId: b.id, userId: user.id } }, create: { businessId: b.id, userId: user.id, ...data }, update: data });
  if (added.length && existing?.photos) await Promise.all(existing.photos.split(",").map(deletePhotoFiles));
  await recomputeRating(b.id); // an edit that goes back to moderation drops out of the average
  revalidatePath(`/business/${slug}`);
  await back(slug, reason ? "Thanks! Your review will appear after a quick check." : "Thanks! Your review is live.");
}

export async function replyToReview(fd: FormData) {
  const slug = String(fd.get("slug")), reply = String(fd.get("reply") ?? "").trim().slice(0, 1000);
  const user = await currentUser();
  if (!user) return;
  // REV-06: owner, admin, or staff with the reviews permission can reply; one reply, editable
  await db.review.updateMany({ where: { id: Number(fd.get("id")), business: ownBusinesses(user, "reviews") }, data: { reply: reply || null } });
  revalidatePath(`/business/${slug}`);
}

export async function reportReview(fd: FormData) {
  const slug = String(fd.get("slug"));
  if (!(await currentUser())) redirect(`/login?next=${encodeURIComponent(`/business/${slug}#reviews`)}`);
  // ponytail: a counter, not per-user report rows; add a Report table if report spam shows up
  await db.review.updateMany({ where: { id: Number(fd.get("id")), status: "published" }, data: { reports: { increment: 1 } } });
  await back(slug, "Thanks, our team will take a look.");
}
