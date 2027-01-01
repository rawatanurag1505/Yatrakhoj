import { z } from "zod";
import { checkPassword, digest, hashPassword } from "./auth";
import { resetLink, resetOk, resetToken, sendEmail } from "./email";
import { saveEmailPref } from "./preferences";
// TRV-01/02, AUTH-10: a traveller's own profile, mobile change, reviews and account deletion. Every function takes the signed-in user.
import type { User } from "@prisma/client";
import { checkOtp, otpOn, requestOtp } from "./auth";
import { db } from "./db";
import { deletePhotoFiles, processPhoto } from "./photos";
import { removeReview } from "./reviews";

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
  if (!otpOn()) return { error: "Changing your number needs a code, and codes are switched off." };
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
  // history follows only a number a code had proven: an unproven one may be somebody else's
  await db.$transaction([
    db.user.update({ where: { id: u.id }, data: { mobile, mobileVerifiedAt: new Date() } }),
    ...(u.mobileVerifiedAt ? [db.enquiry.updateMany({ where: { mobile: u.mobile }, data: { mobile } }), db.optIn.deleteMany({ where: { mobile: u.mobile } })] : []),
  ]);
  return {};
}

export const myReviews = (u: User) => db.review.findMany({ where: { userId: u.id }, orderBy: { createdAt: "desc" }, include: { business: { select: { slug: true, name: true } } } });

// a rejected review stays, or deleting and posting again would undo the moderator
export async function deleteReview(u: User, id: number) {
  if (await db.review.count({ where: { id, userId: u.id, status: { not: "rejected" } } })) await removeReview(id);
}

// AUTH-10: removes the traveller's reviews, trips, sessions, push subscriptions and consents, then blanks the account so the number can sign up again.
// Enquiries stay: they are the business's record of a lead. Owners, staff and admins must hand over or remove their listings first.
export async function deleteAccount(u: User) {
  if (u.isAdmin) return "Admin accounts can't be deleted here.";
  if (await db.business.count({ where: { ownerId: u.id } })) return "You own a listing. Delete it or ask support to transfer it first.";
  if (await db.businessStaff.count({ where: { userId: u.id, pending: false } })) return "Ask the listing owner to remove you from their staff first.";
  for (const r of await db.review.findMany({ where: { userId: u.id } })) await removeReview(r.id);
  await db.$transaction([
    db.optIn.deleteMany({ where: { mobile: u.mobile } }),
    db.pushSub.deleteMany({ where: { userId: u.id } }),
    db.session.deleteMany({ where: { userId: u.id } }),
    db.trip.deleteMany({ where: { userId: u.id } }),
    db.businessStaff.deleteMany({ where: { userId: u.id } }), // unanswered invites
    db.contactMessage.deleteMany({ where: { userId: u.id } }),
    db.user.update({ where: { id: u.id }, data: { mobile: `deleted-${u.id}`, mobileVerifiedAt: null, name: null, photo: null, email: null, emailVerifiedAt: null, passwordHash: null, blocked: true, referralCode: null } }),
  ]);
  if (u.photo) await deletePhotoFiles(u.photo);
  return null;
}

// AUTH-06: email and password, as a second way in. The mobile stays the account; an address only works once its owner
// has confirmed it. Team accounts (ADM-12) still need the mobile code after the password.
export const isAdminAccount = (u: User) => u.isAdmin || !!u.adminRoleId;
export const isStaff = (u: User) => isAdminAccount(u) || u.isVerifier || u.isSales;
const badEmail = (email: string) => (z.email().max(120).safeParse(email.trim().toLowerCase()).success ? null : "That email address doesn't look right.");
export const loginProblem = (email: string, password: string) => badEmail(email) ?? (password.length < 8 || password.length > 200 ? "Use a password of at least 8 characters." : null);

export async function setEmailLogin(u: User, email: string, password: string): Promise<{ ok: boolean; message: string }> {
  // an admin adds only the address: their password is the admin one, and typing it proves it's them
  const admin = isAdminAccount(u);
  const problem = admin ? badEmail(email) ?? (checkPassword(password.slice(0, 200), u.passwordHash) ? null : "That isn't your admin password.") : loginProblem(email, password);
  if (problem) return { ok: false, message: problem };
  const summary = await db.optIn.findFirst({ where: { mobile: u.mobile, channel: "email", purpose: "summary" } });
  const saved = await saveEmailPref(u, email, !!summary);
  if (!saved.ok || admin) return saved;
  await db.user.update({ where: { id: u.id }, data: { passwordHash: hashPassword(password) } });
  return saved;
}

// Sign-up without a code, only while codes are off. A number or address that already has an account is refused, never taken over:
// nothing proves who is typing it.
export async function registerWithPassword(input: { name: string; mobile: string; email: string; password: string }) {
  if (otpOn()) return { ok: false, error: "Sign up with a mobile code." } as const;
  const name = input.name.replace(/\s+/g, " ").trim().slice(0, 60), email = input.email.trim().toLowerCase(), { mobile, password } = input;
  if (!name) return { ok: false, error: "Enter your name." } as const;
  if (!MOBILE.test(mobile)) return { ok: false, error: "Enter a 10-digit mobile number." } as const;
  const problem = loginProblem(email, password);
  if (problem) return { ok: false, error: problem } as const;
  if (await db.user.findFirst({ where: { OR: [{ mobile }, { email }] }, select: { id: true } }))
    return { ok: false, error: "That mobile number or email already has an account. Log in instead." } as const;
  const user = await db.user.create({ data: { mobile, name, email, passwordHash: hashPassword(password) } }); // confirmed only by the emailed link
  return { ok: true, user } as const;
}

const NOBODY = hashPassword("nobody"); // checked when no account matches, so timing doesn't tell
export async function emailLogin(email: string, password: string) {
  if (badEmail(email) || !password || password.length > 200) return null;
  // with codes off the password is the only way in, so an unconfirmed address still logs in (it just can't reset the password)
  const list = await db.user.findMany({ where: { email: email.trim().toLowerCase(), ...(otpOn() && { emailVerifiedAt: { not: null } }), passwordHash: { not: null }, blocked: false },
    orderBy: { emailVerifiedAt: { sort: "desc", nulls: "last" } }, take: 5 });
  if (!list.length) checkPassword(password, NOBODY);
  return list.find((u) => checkPassword(password, u.passwordHash)) ?? null;
}

// Password reset by email, for confirmed addresses with a password. Team accounts are left out on purpose: with codes off
// their password is the only factor, so an inbox must not be enough to take one over (admins use scripts/set-admin.ts).
const canReset = (u: User) => !u.blocked && !!u.email && !!u.emailVerifiedAt && !!u.passwordHash && !isStaff(u);

// Mails one link per account that uses the address, or nothing. The caller must show the same answer either way.
export async function requestReset(email: string) {
  const address = email.trim().toLowerCase();
  if (badEmail(address)) return;
  const list = (await db.user.findMany({ where: { email: address, emailVerifiedAt: { not: null }, passwordHash: { not: null }, blocked: false }, take: 5 })).filter(canReset);
  if (!list.length) return;
  const links = list.map((u) => `Account with mobile ending ${u.mobile.slice(-4)}:\n${resetLink(resetToken(u))}`).join("\n\n");
  await sendEmail(address, "Reset your YatraKhoj password", `Open this link to choose a new password. It works once, for one hour.\n\n${links}\n\nIf you didn't ask for this, ignore this email: your password stays as it is.`);
}

// The account a link is for, checked again now: it may have been blocked or joined the team since the link was sent.
export async function accountForReset(token: string) {
  const id = /^(\d{1,9})\./.exec(token)?.[1];
  const u = id ? await db.user.findUnique({ where: { id: Number(id) } }) : null;
  return u && canReset(u) && resetOk(u, token) ? u : null;
}

export async function resetPassword(token: string, password: string): Promise<"ok" | "short" | "expired"> {
  if (password.length < 8 || password.length > 200) return "short";
  const u = await accountForReset(token);
  if (!u) return "expired";
  const { count } = await db.user.updateMany({ where: { id: u.id, passwordHash: u.passwordHash }, data: { passwordHash: hashPassword(password) } }); // once, even if sent twice
  if (!count) return "expired";
  // signed out everywhere, and the failed tries that may have locked the address are forgotten
  await db.$transaction([db.session.deleteMany({ where: { userId: u.id } }), db.hit.deleteMany({ where: { key: { startsWith: `pw:${digest(u.email!)}` } } })]);
  return "ok";
}
