// Self-check for the business referral discount (PAY-16): who can refer whom, when a credit is earned, spent, capped, voided.
// Uses the dev DB: throwaway businesses and users, removed at the end. Run: npx tsx --env-file=.env scripts/referrals-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { activate, createPayment, refund } from "../lib/payments";
import { applyReferralCode, ensureCode, referralDiscount } from "../lib/referrals";

const TAG = Date.now().toString(36), DAY = 86400_000;
const err = (r: unknown) => ("error" in (r as object) ? (r as { error: string }).error : null);

async function main() {
  const src = await db.business.findFirstOrThrow(), admin = await db.user.findFirstOrThrow({ where: { isAdmin: true } });
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _id, slug, claimToken, ownerId, referralCode, autoRenewSubId, ...rest } = src;
  const ids: number[] = [], users: number[] = [];
  const mk = async (n: string, o: { ownerId?: number; plan?: string; expires?: Date } = {}) => {
    const b = await db.business.create({ data: { ...rest, slug: `ref-check-${TAG}-${n}`, ownerId: o.ownerId ?? null, status: "approved", plan: o.plan ?? "free", planExpiresAt: o.expires ?? null, remindersSent: "" } });
    ids.push(b.id); return b;
  };
  // pays for a plan the way an admin-approved offline payment does
  const pay = async (businessId: number, plan: string, coupon?: string) => {
    const r = await createPayment(businessId, plan, "upi", admin.id, null, { reference: `r${Math.random()}`, coupon });
    assert.ok("payment" in r, JSON.stringify(r));
    await activate(r.payment!.id, { approvedById: admin.id });
    return db.payment.findUniqueOrThrow({ where: { id: r.payment!.id }, include: { invoice: true } });
  };
  const status = (referredId: number) => db.referral.findUniqueOrThrow({ where: { referredId } }).then((r) => r.status);
  try {
    const owner = await db.user.create({ data: { mobile: `73${TAG.padEnd(8, "0").slice(0, 8)}` } }); users.push(owner.id);
    const refOwner = await db.user.create({ data: { mobile: `74${TAG.padEnd(8, "0").slice(0, 8)}` } }); users.push(refOwner.id);
    await db.optIn.create({ data: { mobile: refOwner.mobile, channel: "whatsapp", purpose: "alerts", source: "admin" } });
    const a = await mk("a", { ownerId: refOwner.id, plan: "starter", expires: new Date(Date.now() + 100 * DAY) }), b = await mk("b"), same = await mk("same", { ownerId: owner.id }), mine = await mk("mine", { ownerId: owner.id });

    // a code is made once and stays
    const code = await ensureCode(a.id);
    assert.match(code, /^YK[0-9A-F]{8}$/);
    assert.equal(await ensureCode(a.id), code);

    // who can use a code
    assert.equal(err(await applyReferralCode(b.id, "YKNOPE")), "That referral code isn't valid.");
    assert.equal(err(await applyReferralCode(a.id, code)), "You can't use your own referral code.");
    await db.business.update({ where: { id: same.id }, data: { referralCode: `YK${TAG}`.toUpperCase().slice(0, 10) } });
    assert.equal(err(await applyReferralCode(mine.id, (await db.business.findUniqueOrThrow({ where: { id: same.id } })).referralCode!)), "You can't use your own referral code.", "another listing of the same owner");
    assert.equal(err(await applyReferralCode(b.id, ` ${code.toLowerCase()} `)), null, "any case, spaces ignored");
    assert.equal(err(await applyReferralCode(b.id, code)), "A referral code is already applied.");
    assert.equal(await status(b.id), "pending");
    assert.deepEqual(await referralDiscount(a.id, 50000), { credits: 0, discountPaise: 0 }, "nothing earned before b pays");

    // b's first paid plan earns a credit; a second payment doesn't earn another
    const bp = await pay(b.id, "starter");
    assert.equal(await status(b.id), "earned");
    await pay(b.id, "starter");
    assert.equal(await db.referral.count({ where: { referrerId: a.id } }), 1);
    // the referrer is told once (fire-and-forget after the payment, so give it a moment)
    await new Promise((r) => setTimeout(r, 500));
    assert.equal(await db.notification.count({ where: { mobile: refOwner.mobile, event: "referral", status: "sent" } }), 1, "one message, not one per payment");
    // a business that has already paid can't take a code any more
    assert.equal(err(await applyReferralCode(b.id, code)), "A referral code is already applied.");
    assert.equal(err(await applyReferralCode((await mk("late")).id, code)), null);
    const paidFirst = await mk("paid"); await pay(paidFirst.id, "starter");
    assert.equal(err(await applyReferralCode(paidFirst.id, code)), "Referral codes are for a first plan purchase.");

    // a's renewal takes 10% off the price before GST; an upgrade doesn't; a coupon wins and keeps the credit
    assert.deepEqual(await referralDiscount(a.id, 50000), { credits: 1, discountPaise: 5000 });
    const adm = await db.coupon.create({ data: { code: `RC${TAG}`.toUpperCase(), kind: "percent", value: 20, createdBy: admin.id } });
    const withCoupon = await createPayment(a.id, "starter", "upi", admin.id, null, { reference: "c", coupon: adm.code });
    assert.ok("payment" in withCoupon && withCoupon.payment!.referralCredits === 0 && withCoupon.payment!.discountPaise === 10000);
    await db.payment.update({ where: { id: withCoupon.payment!.id }, data: { status: "rejected" } });
    const up = await createPayment(a.id, "growth", "upi", admin.id, null, { reference: "u" });
    assert.ok("payment" in up && up.payment!.kind === "upgrade" && up.payment!.referralCredits === 0, "upgrades don't use credits");
    await db.payment.update({ where: { id: up.payment!.id }, data: { status: "rejected" } });
    assert.equal(await status(b.id), "earned", "still unused");

    const renewal = await pay(a.id, "starter");
    assert.deepEqual([renewal.kind, renewal.discountPaise, renewal.amountPaise, renewal.referralCredits], ["renewal", 5000, 45000, 1]);
    assert.equal(renewal.taxPaise, Math.round((45000 * 18) / 100), "GST on the discounted price");
    assert.deepEqual(JSON.parse(renewal.invoice!.data).discount, { code: "REFERRAL", paise: 5000 });
    assert.equal(await status(b.id), "used");
    assert.equal((await db.referral.findUniqueOrThrow({ where: { referredId: b.id } })).usedPaymentId, renewal.id);
    const next = await createPayment(a.id, "starter", "upi", admin.id, null, { reference: "n" });
    assert.ok("payment" in next && next.payment!.discountPaise === 0, "a credit is spent once");
    await db.payment.update({ where: { id: next.payment!.id }, data: { status: "rejected" } });

    // at most 3 credits count, and the price never goes below ₹1
    for (let i = 0; i < 4; i++) { const r = await mk(`n${i}`); await db.referral.create({ data: { referrerId: a.id, referredId: r.id, status: "earned" } }); }
    assert.deepEqual(await referralDiscount(a.id, 50000), { credits: 3, discountPaise: 15000 });
    assert.deepEqual(await referralDiscount(a.id, 100), { credits: 0, discountPaise: 0 });

    // refunding the referred business's first payment in full takes an unused credit back
    const c = await mk("c"), d = await mk("d");
    await applyReferralCode(c.id, code); await applyReferralCode(d.id, code);
    const cp = await pay(c.id, "starter"); await pay(d.id, "starter");
    assert.equal(await status(c.id), "earned");
    await refund(cp.id, cp.totalPaise);
    assert.equal(await status(c.id), "void");
    assert.equal(await status(d.id), "earned", "others are unaffected");
    void bp;
    console.log("referrals-check: all passed");
    await db.coupon.delete({ where: { id: adm.id } });
  } finally {
    await db.referral.deleteMany({ where: { OR: [{ referrerId: { in: ids } }, { referredId: { in: ids } }] } });
    await db.invoice.deleteMany({ where: { payment: { businessId: { in: ids } } } });
    await db.payment.deleteMany({ where: { businessId: { in: ids } } });
    await db.business.deleteMany({ where: { id: { in: ids } } });
    await db.notification.deleteMany({ where: { event: "referral", mobile: { startsWith: "74" }, dedupe: { startsWith: "referral:" } } });
    await db.optIn.deleteMany({ where: { mobile: { in: (await db.user.findMany({ where: { id: { in: users } }, select: { mobile: true } })).map((u) => u.mobile) } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.coupon.deleteMany({ where: { code: `RC${TAG}`.toUpperCase() } });
  }
}
main().finally(() => db.$disconnect());
