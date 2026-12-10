// TRV-01/02, AUTH-10: a traveller's own profile, mobile change, reviews and account deletion. Every function takes the signed-in user.
import type { User } from "@prisma/client";
import { checkOtp, requestOtp } from "./auth";
import { db } from "./db";
import { deletePhotoFiles, processPhoto } from "./photos";
import { recomputeRating } from "./reviews";

const MOBILE = /^\d{10}$/;

export async function saveProfile(u: User, name: string, photo: File | null) {
  const n = name.replace(/\s+/g, " ").trim().slice(0, 60);
  if (!n) return "Enter your name.";
  let file: string | undefined;
  if (photo?.size) {
    try { file = await processPhoto(Buffer.from(await photo.arrayBuffer()), 200); } catch (e) { return (e as Error).message; }
  }
  await db.user.update({ where: { id: u.id }, data: { name: n, ...(file && { photo: file }) } });
  if (file && u.photo) await deletePhotoFiles(u.photo);
  return "Saved.";
}

// Step 1 of changing number: text a code to the NEW number. A number that already has an account gets the same answer as any other failure.
export async function startChangeMobile(u: User, mobile: string) {
  if (!MOBILE.test(mobile)) return { error: "Enter a 10-digit mobile number." };
  if (mobile === u.mobile) return { error: "That is already your number." };
  if (await db.user.findUnique({ where: { mobile } })) return { error: "That number can't be used. Try a different one." };
  const r = await requestOtp(mobile);
  return r.ok ? {} : { error: r.error };
}

// Step 2: the code proves the new number. Enquiries and opt-ins follow the number, so history stays and old consent doesn't carry over.
export async function confirmChangeMobile(u: User, mobile: string, code: string) {
  if (!MOBILE.test(mobile) || !/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code." };
  if (await db.user.findUnique({ where: { mobile } })) return { error: "That number can't be used. Try a different one." };
  const r = await checkOtp(mobile, code);
  if (!r.ok) return { error: r.error };
  await db.$transaction([
    db.user.update({ where: { id: u.id }, data: { mobile } }),
    db.enquiry.updateMany({ where: { mobile: u.mobile }, data: { mobile } }),
    db.optIn.deleteMany({ where: { mobile: u.mobile } }),
  ]);
  return {};
}

export const myReviews = (u: User) => db.review.findMany({ where: { userId: u.id }, orderBy: { createdAt: "desc" }, include: { business: { select: { slug: true, name: true } } } });

export async function deleteReview(u: User, id: number) {
  const r = await db.review.findFirst({ where: { id, userId: u.id } });
  if (!r) return;
  await db.review.delete({ where: { id } });
  await Promise.all(r.photos.split(",").filter(Boolean).map(deletePhotoFiles));
  await recomputeRating(r.businessId);
}

// AUTH-10: removes the traveller's reviews, trips, sessions, push subscriptions and consents, then blanks the account so the number can sign up again.
// Enquiries stay: they are the business's record of a lead. Owners, staff and admins must hand over or remove their listings first.
export async function deleteAccount(u: User) {
  if (u.isAdmin) return "Admin accounts can't be deleted here.";
  if (await db.business.count({ where: { ownerId: u.id } })) return "You own a listing. Delete it or ask support to transfer it first.";
  if (await db.businessStaff.count({ where: { userId: u.id } })) return "Ask the listing owner to remove you from their staff first.";
  for (const r of await db.review.findMany({ where: { userId: u.id } })) await deleteReview(u, r.id);
  await db.$transaction([
    db.optIn.deleteMany({ where: { mobile: u.mobile } }),
    db.pushSub.deleteMany({ where: { userId: u.id } }),
    db.session.deleteMany({ where: { userId: u.id } }),
    db.trip.deleteMany({ where: { userId: u.id } }),
    db.user.update({ where: { id: u.id }, data: { mobile: `deleted-${u.id}`, name: null, photo: null, email: null, emailVerifiedAt: null, blocked: true, referralCode: null } }),
  ]);
  if (u.photo) await deletePhotoFiles(u.photo);
  return null;
}
