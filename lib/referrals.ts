// PAY-16: business-to-business referral discount on renewal. A business shares its code; a NEW business enters it before its first
// plan purchase. When that first payment is paid, the referrer earns one credit; each unused credit takes 10% off a later RENEWAL
// (up to 3 credits at a time), on the price before GST. A credit is spent when the renewal it discounted is paid.
// ponytail: credits are spent at payment time, not reserved at checkout, so two renewals created in the same instant could both use
// one credit. Reserve them in createPayment (like coupon holds) if that ever matters. Not stacked with a coupon: a coupon wins.
import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { MIN_CHARGE } from "./coupons";
import { db } from "./db";
import { alertOwner } from "./notifications";

export const REFERRAL_PCT = 10, MAX_CREDITS = 3;
const PAID = ["paid", "partially_refunded", "refunded"];

export const normalizeRef = (c: string) => c.trim().toUpperCase().replace(/\s+/g, "");

export async function ensureCode(businessId: number) {
  const b = await db.business.findUniqueOrThrow({ where: { id: businessId }, select: { referralCode: true } });
  if (b.referralCode) return b.referralCode;
  const code = `YK${randomBytes(4).toString("hex").toUpperCase()}`;
  await db.business.update({ where: { id: businessId }, data: { referralCode: code } });
  return code;
}

// The new business enters a referrer's code. Recorded as pending; the referrer is rewarded only once this business has paid.
export async function applyReferralCode(businessId: number, input: string) {
  const [me, referrer] = await Promise.all([
    db.business.findUniqueOrThrow({ where: { id: businessId } }),
    db.business.findUnique({ where: { referralCode: normalizeRef(input) } }),
  ]);
  if (!referrer || referrer.status !== "approved") return { error: "That referral code isn't valid." } as const;
  if (referrer.id === me.id || (me.ownerId && referrer.ownerId === me.ownerId)) return { error: "You can't use your own referral code." } as const;
  if (await db.referral.findUnique({ where: { referredId: me.id } })) return { error: "A referral code is already applied." } as const;
  if (await db.payment.count({ where: { businessId: me.id, status: { in: PAID } } })) return { error: "Referral codes are for a first plan purchase." } as const;
  await db.referral.create({ data: { referrerId: referrer.id, referredId: me.id } });
  return { ok: true } as const;
}

// What a renewal would get off today. Shown on the billing page and worked out again when the payment is created.
export async function referralDiscount(businessId: number, amountPaise: number) {
  const earned = await db.referral.count({ where: { referrerId: businessId, status: "earned" } }), credits = Math.min(earned, MAX_CREDITS);
  const discountPaise = Math.min(Math.floor((amountPaise * REFERRAL_PCT * credits) / 100), amountPaise - MIN_CHARGE);
  return discountPaise > 0 ? { credits, discountPaise } : { credits: 0, discountPaise: 0 };
}

// Called inside activate()'s transaction for every paid payment
export async function settleReferrals(tx: Prisma.TransactionClient, p: { id: number; businessId: number; referralCredits: number }) {
  if (p.referralCredits > 0) { // spend the oldest credits this renewal used
    const ids = (await tx.referral.findMany({ where: { referrerId: p.businessId, status: "earned" }, orderBy: { id: "asc" }, take: p.referralCredits, select: { id: true } })).map((r) => r.id);
    await tx.referral.updateMany({ where: { id: { in: ids } }, data: { status: "used", usedPaymentId: p.id } });
  }
  // first paid plan of a referred business earns its referrer one credit
  if (!(await tx.payment.count({ where: { businessId: p.businessId, status: { in: PAID }, id: { not: p.id } } })))
    await tx.referral.updateMany({ where: { referredId: p.businessId, status: "pending" }, data: { status: "earned", earnedAt: new Date() } });
}


// Tells the referrer their credit is ready. Safe to call after every paid payment: the dedupe key is the referral, so it goes out once.
export async function notifyReferrer(paymentId: number) {
  const p = await db.payment.findUnique({ where: { id: paymentId }, select: { businessId: true } });
  const r = p && (await db.referral.findFirst({ where: { referredId: p.businessId, status: { in: ["earned", "used"] } } }));
  if (!r) return;
  const referred = await db.business.findUnique({ where: { id: r.referredId }, select: { name: true } });
  await alertOwner(r.referrerId, "referral", String(r.id), { template: "yk_referral", vars: [referred?.name ?? "A business", r.referrerId] },
    { title: "Referral credit earned", body: `${referred?.name ?? "A business"} paid for a plan with your code: ${REFERRAL_PCT}% off a renewal.`, url: `/dashboard/${r.referrerId}/billing` });
}
