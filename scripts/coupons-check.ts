// Self-check for coupons (PAY-14): discount maths, GST on the discounted amount, limits, dates, plans, one use per business, invoice.
// Uses the dev DB: throwaway businesses and coupons, removed at the end. Run: npx tsx --env-file=.env scripts/coupons-check.ts
import assert from "node:assert/strict";
import { applyCoupon, normalize } from "../lib/coupons";
import { db } from "../lib/db";
import { activate, createPayment } from "../lib/payments";

const DAY = 86400_000, TAG = `CHK${Date.now().toString(36).toUpperCase()}`;
const err = (r: unknown) => ("error" in (r as object) ? (r as { error: string }).error : null);

async function main() {
  const src = await db.business.findFirstOrThrow(), admin = await db.user.findFirstOrThrow({ where: { isAdmin: true } });
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _id, slug, claimToken, referralCode, autoRenewSubId, ...rest } = src;
  const mk = (n: number) => db.business.create({ data: { ...rest, slug: `coupon-check-${Date.now()}-${n}`, plan: "free", planExpiresAt: null, remindersSent: "" } });
  const [b1, b2, b3] = [await mk(1), await mk(2), await mk(3)];
  const coupon = (code: string, o: Partial<{ kind: string; value: number; maxUses: number; startsAt: Date; endsAt: Date; plans: string; enabled: boolean }> = {}) =>
    db.coupon.create({ data: { code: `${TAG}${code}`, kind: "percent", value: 20, createdBy: admin.id, ...o } });
  const price = (await db.plan.findUniqueOrThrow({ where: { key: "starter" } })).pricePaise; // ₹500 = 50000 paise
  const ctx = (b: { id: number }, planKey = "starter") => ({ businessId: b.id, planKey, amountPaise: price });
  try {
    assert.equal(normalize(" ab c-1 "), "ABC-1");

    // percent: 20% off ₹500 = ₹100; GST is charged on what is left, and the invoice shows both
    await coupon("P20");
    const code = `${TAG}P20`.toLowerCase(); // typed in any case
    const p = await createPayment(b1.id, "starter", "upi", admin.id, null, { reference: "c1", coupon: code });
    assert.ok("payment" in p && p.payment);
    const pay = p.payment!;
    assert.equal(pay.discountPaise, price / 5);
    assert.equal(pay.amountPaise, price - price / 5);
    assert.equal(pay.taxPaise, Math.round(((price - price / 5) * 18) / 100));
    assert.equal(pay.totalPaise, pay.amountPaise + pay.taxPaise);
    const inv = (await activate(pay.id, { approvedById: admin.id }))!;
    const d = JSON.parse(inv.data);
    assert.deepEqual(d.discount, { code: `${TAG}P20`, paise: pay.discountPaise });
    assert.equal(d.line.taxable, pay.amountPaise);
    assert.equal(d.total, pay.totalPaise);

    // one use per business, but another business can use it
    assert.equal(err(await applyCoupon(code, ctx(b1))), "You have already used that code.");
    assert.equal(err(await applyCoupon(code, ctx(b2))), null);

    // flat is in paise; a coupon never takes the price below ₹1
    await coupon("F100", { kind: "flat", value: 10000 });
    await coupon("BIG", { kind: "flat", value: price * 10 });
    await coupon("FULL", { value: 100 });
    assert.equal((await applyCoupon(`${TAG}F100`, ctx(b2)) as { discountPaise: number }).discountPaise, 10000);
    assert.equal((await applyCoupon(`${TAG}BIG`, ctx(b2)) as { discountPaise: number }).discountPaise, price - 100);
    assert.equal((await applyCoupon(`${TAG}FULL`, ctx(b2)) as { discountPaise: number }).discountPaise, price - 100);

    // validity dates, switched off, unknown: all the same message
    await coupon("OLD", { endsAt: new Date(Date.now() - DAY) });
    await coupon("SOON", { startsAt: new Date(Date.now() + DAY) });
    await coupon("OFF", { enabled: false });
    for (const c of ["OLD", "SOON", "OFF", "NOPE"]) assert.equal(err(await applyCoupon(`${TAG}${c}`, ctx(b2))), "That code isn't valid.");

    // plan list
    await coupon("GROWTHONLY", { plans: "growth" });
    assert.equal(err(await applyCoupon(`${TAG}GROWTHONLY`, ctx(b2))), "That code doesn't apply to this plan.");
    assert.equal(err(await applyCoupon(`${TAG}GROWTHONLY`, ctx(b2, "growth"))), null);

    // total usage limit: the second business is the last, the third is refused. An unfinished checkout holds a use for an hour.
    await coupon("TWO", { maxUses: 2 });
    const t2 = await createPayment(b2.id, "starter", "upi", admin.id, null, { reference: "c2", coupon: `${TAG}TWO` });
    assert.ok("payment" in t2);
    assert.equal(err(await applyCoupon(`${TAG}TWO`, ctx(b3))), null, "one of two used");
    await db.payment.update({ where: { id: (t2 as { payment: { id: number } }).payment.id }, data: { status: "paid" } });
    const t3 = await createPayment(b3.id, "starter", "upi", admin.id, null, { reference: "c3", coupon: `${TAG}TWO` });
    assert.ok("payment" in t3);
    const b4 = await mk(4);
    try { assert.equal(err(await applyCoupon(`${TAG}TWO`, ctx(b4))), "That code has been fully used."); } finally {
      await db.payment.deleteMany({ where: { businessId: b4.id } }); await db.business.delete({ where: { id: b4.id } });
    }

    // a bad code stops the payment: nothing is created and no price is guessed
    const before = await db.payment.count({ where: { businessId: b3.id } });
    assert.equal(err(await createPayment(b3.id, "starter", "upi", admin.id, null, { reference: "c4", coupon: `${TAG}NOPE` })), "That code isn't valid.");
    assert.equal(await db.payment.count({ where: { businessId: b3.id } }), before);

    // no coupon: unchanged
    const plain = await createPayment(b3.id, "growth", "upi", admin.id, null, { reference: "c5" });
    assert.ok("payment" in plain && plain.payment!.discountPaise === 0 && plain.payment!.couponId === null);
    console.log("coupons-check: all passed");
  } finally {
    const ids = [b1.id, b2.id, b3.id];
    await db.invoice.deleteMany({ where: { payment: { businessId: { in: ids } } } });
    await db.payment.deleteMany({ where: { businessId: { in: ids } } });
    await db.business.deleteMany({ where: { id: { in: ids } } });
    await db.coupon.deleteMany({ where: { code: { startsWith: TAG } } });
  }
}
main().finally(() => db.$disconnect());
