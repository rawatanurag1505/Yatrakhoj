import { createHash, randomInt, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { User } from "@prisma/client";
import { db } from "./db";
import { sendSms } from "./notify";

// AUTH-01: 6 digits, 5 min expiry, resend after 30 s, 5 codes/hour, 5 wrong entries -> 60 min block
const TTL = 5 * 60_000, RESEND = 30_000, HOUR = 3600_000, MAX = 5;

// OTP_ENABLED=0 turns every SMS code off while there is no SMS provider: people sign up and log in with email and password.
// The mobile and email are then taken on trust. Anything else (or unset) keeps codes on.
export const otpOn = () => process.env.OTP_ENABLED !== "0";

export const digest = (s: string) => createHash("sha256").update(s + (process.env.AUTH_SECRET ?? "")).digest("hex");
type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export async function requestOtp(mobile: string): Promise<Result<null>> {
  const now = Date.now();
  const o = await db.otp.findUnique({ where: { mobile } });
  if (o?.blockedUntil && o.blockedUntil.getTime() > now) return { ok: false, error: "Too many attempts. Try again in an hour." };
  if (o && now - o.sentAt.getTime() < RESEND) return { ok: false, error: "Please wait 30 seconds before asking for a new code." };
  const fresh = o && now - o.windowStart.getTime() < HOUR;
  if (fresh && o.sendCount >= MAX) return { ok: false, error: "Too many codes requested. Try again later." };

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const data = {
    codeHash: digest(code), expiresAt: new Date(now + TTL), sentAt: new Date(now), blockedUntil: null,
    windowStart: fresh ? o.windowStart : new Date(now), sendCount: fresh ? o.sendCount + 1 : 1, ...(!fresh && { failCount: 0 }),
  };
  await db.otp.upsert({ where: { mobile }, create: { mobile, ...data }, update: data });
  try { await sendSms(mobile, "otp", code); } catch (e) {
    console.error("OTP SMS failed:", (e as Error).message);
    return { ok: false, error: "We couldn't send the code right now. Try again in a minute." };
  }
  return { ok: true, value: null };
}

// Checks (and consumes) the code sent to a mobile. Shared by sign-in and the change-number flow.
export async function checkOtp(mobile: string, code: string) {
  const now = Date.now();
  const o = await db.otp.findUnique({ where: { mobile } });
  if (!o) return { ok: false, error: "Request a new code." } as const;
  if (o.blockedUntil && o.blockedUntil.getTime() > now) return { ok: false, error: "Too many attempts. Try again in an hour." } as const;
  // the try is counted in one statement before the code is compared, so parallel guesses can't share a count
  const tried = await db.otp.updateMany({ where: { mobile, failCount: { lt: MAX } }, data: { failCount: { increment: 1 } } });
  if (!tried.count) return { ok: false, error: "Too many attempts. Try again in an hour." } as const;
  const match = timingSafeEqual(Buffer.from(o.codeHash), Buffer.from(digest(code)));
  if (!match) {
    const spent = ((await db.otp.findUnique({ where: { mobile } }))?.failCount ?? MAX) >= MAX;
    if (spent) await db.otp.updateMany({ where: { mobile }, data: { blockedUntil: new Date(now + HOUR) } });
    return { ok: false, error: spent ? "Too many attempts. Try again in an hour." : "Wrong code." } as const;
  }
  if (o.expiresAt.getTime() < now) return { ok: false, error: "Code expired. Request a new one." } as const;
  if (!(await db.otp.deleteMany({ where: { mobile } })).count) return { ok: false, error: "Request a new code." } as const;
  return { ok: true } as const;
}

// On success returns the user, creating the account on first login. Messages never reveal whether an account exists (AUTH-08).
export async function verifyOtp(mobile: string, code: string) {
  const r = await checkOtp(mobile, code);
  if (!r.ok) return r;
  return { ok: true, value: await proveMobile(await db.user.upsert({ where: { mobile }, create: { mobile }, update: {} })) } as const;
}

// The first time a code proves a number, whoever typed it in earlier is put out: their sessions end, and on an ordinary
// account their password and email go too. Team accounts keep theirs, as their sign-in also needs a code to this number.
async function proveMobile(u: User) {
  if (u.mobileVerifiedAt) return u;
  const team = u.isAdmin || !!u.adminRoleId || u.isSales || u.isVerifier;
  const [, proven] = await db.$transaction([
    db.session.deleteMany({ where: { userId: u.id } }),
    db.user.update({ where: { id: u.id }, data: { mobileVerifiedAt: new Date(), ...(!team && { passwordHash: null, email: null, emailVerifiedAt: null }) } }),
  ]);
  return proven;
}

export function hashPassword(pw: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(pw, salt, 64).toString("hex")}`;
}
export function checkPassword(pw: string, stored: string | null) {
  if (!stored) return false;
  const [salt, h] = stored.split(":");
  return timingSafeEqual(Buffer.from(h, "hex"), scryptSync(pw, salt, 64));
}
