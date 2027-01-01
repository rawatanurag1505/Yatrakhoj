// Self-check for GST, pro-rating, activation, refunds and the daily job. Run: npx tsx --env-file=.env scripts/payments-check.ts
// Uses the dev DB: creates a throwaway business and removes it at the end. Never calls Razorpay.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { db } from "../lib/db";
import { activate, createPayment, dailyJob, gstSplit, newExpiry, quote, refund, verifyCheckout, verifyWebhook } from "../lib/payments";

process.env.RAZORPAY_KEY_SECRET = "test_secret";
process.env.RAZORPAY_WEBHOOK_SECRET = "hook_secret";
delete process.env.RAZORPAY_KEY_ID; // keeps dailyJob's reconciliation (network) off
const DAY = 86400_000;

// GST: same state splits CGST/SGST, odd paisa goes to SGST; other states pay IGST, same total
assert.deepEqual(gstSplit(100000, "05"), { cgst: 9000, sgst: 9000, igst: 0, tax: 18000 });
assert.deepEqual(gstSplit(105, "05"), { cgst: 9, sgst: 10, igst: 0, tax: 19 });
assert.deepEqual(gstSplit(100000, "27"), { cgst: 0, sgst: 0, igst: 18000, tax: 18000 });

const P = (key: string, pricePaise: number) => ({ key, name: key, pricePaise, months: 12, sort: 0 });
const starter = P("starter", 50000), growth = P("growth", 100000), now = Date.now();
const in6m = { plan: "starter", planExpiresAt: new Date(now + 6 * 30.44 * DAY) };
assert.deepEqual(quote({ plan: "free", planExpiresAt: null }, starter, null, now), { kind: "new", amountPaise: 50000 });
assert.deepEqual(quote({ plan: "starter", planExpiresAt: new Date(now - DAY) }, starter, starter, now), { kind: "new", amountPaise: 50000 }, "lapsed = new");
assert.deepEqual(quote(in6m, starter, starter, now), { kind: "renewal", amountPaise: 50000 });
assert.deepEqual(quote(in6m, growth, starter, now), { kind: "upgrade", amountPaise: 25000 }, "half the term left = half the difference");
assert.ok("error" in quote({ plan: "growth", planExpiresAt: in6m.planExpiresAt }, starter, growth, now), "no mid-term downgrade");
assert.ok("error" in quote(in6m, P("free", 0), starter, now));

const e = new Date("2027-03-31T00:00:00Z");
assert.equal(newExpiry({ plan: "starter", planExpiresAt: e }, "upgrade", 12, new Date("2026-11-22")), e);
assert.equal(newExpiry({ plan: "starter", planExpiresAt: e }, "renewal", 12, new Date("2026-11-22")).getUTCFullYear(), 2028, "renewal stacks on expiry");

// signatures
const sig = createHmac("sha256", "test_secret").update("order_1|pay_1").digest("hex");
assert.ok(verifyCheckout("order_1", "pay_1", sig));
assert.ok(!verifyCheckout("order_1", "pay_2", sig));
const body = '{"event":"payment.captured"}', hsig = createHmac("sha256", "hook_secret").update(body).digest("hex");
assert.ok(verifyWebhook(body, hsig));
assert.ok(!verifyWebhook(body + " ", hsig) && !verifyWebhook(body, null));

const pay = async (...a: Parameters<typeof createPayment>) => {
  const r = await createPayment(...a);
  if (!("payment" in r) || !r.payment) throw new Error(`createPayment: ${"error" in r ? r.error : "?"}`);
  return r.payment;
};

async function flow() {
  const src = await db.business.findFirstOrThrow();
  const admin = await db.user.findFirstOrThrow({ where: { isAdmin: true } });
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _id, slug, claimToken, referralCode, autoRenewSubId, ...rest } = src;
  const b = await db.business.create({ data: { ...rest, slug: `pay-check-${Date.now()}`, plan: "free", planExpiresAt: null, remindersSent: "" } });
  try {
    assert.ok("error" in (await createPayment(b.id, "starter", "upi", admin.id, "BADGSTIN")));
    const r1 = await pay(b.id, "starter", "upi", admin.id, "27ABCDE1234F1Z5", { reference: "UTR1" });
    assert.equal(r1.status, "pending_approval");
    assert.equal(r1.totalPaise, 59000);

    // idempotent: second call does nothing, one invoice
    const inv1 = await activate(r1.id, { approvedById: admin.id });
    assert.ok(inv1 && (await activate(r1.id)) === null);
    assert.equal(await db.invoice.count({ where: { paymentId: r1.id } }), 1);
    assert.match(inv1.number, /^YK\d{4}-\d{6}$/);
    assert.equal(JSON.parse(inv1.data).igst, 9000, "Maharashtra GSTIN pays IGST");
    let cur = await db.business.findUniqueOrThrow({ where: { id: b.id } });
    assert.equal(cur.plan, "starter");
    const exp1 = cur.planExpiresAt!;
    assert.ok(Math.abs(exp1.getTime() - Date.now() - 365 * DAY) < 2 * DAY);

    // renewal stacks, invoice numbers are sequential
    const r2 = await pay(b.id, "starter", "cash", admin.id, null, { reference: "R2" });
    assert.equal(r2.kind, "renewal");
    const inv2 = (await activate(r2.id))!;
    assert.equal(Number(inv2.number.slice(-6)), Number(inv1.number.slice(-6)) + 1);
    cur = await db.business.findUniqueOrThrow({ where: { id: b.id } });
    assert.ok(cur.planExpiresAt!.getTime() - exp1.getTime() > 360 * DAY);

    // upgrade keeps the expiry
    const r3 = await pay(b.id, "growth", "bank", admin.id, null, { reference: "R3" });
    assert.equal(r3.kind, "upgrade");
    await activate(r3.id);
    const up = await db.business.findUniqueOrThrow({ where: { id: b.id } });
    assert.equal(up.plan, "growth");
    assert.equal(up.planExpiresAt!.getTime(), cur.planExpiresAt!.getTime());

    // partial refund keeps the plan, refunding an upgrade in full goes back to the plan before it
    await refund(r3.id, 100);
    assert.equal((await db.business.findUniqueOrThrow({ where: { id: b.id } })).plan, "growth");
    await assert.rejects(refund(r3.id, r3.totalPaise));
    await refund(r3.id, r3.totalPaise - 100);
    assert.equal((await db.payment.findUniqueOrThrow({ where: { id: r3.id } })).status, "refunded");
    assert.equal((await db.business.findUniqueOrThrow({ where: { id: b.id } })).plan, "starter");

    // daily job: reminder once per threshold, then expiry after grace
    await db.business.update({ where: { id: b.id }, data: { plan: "starter", planExpiresAt: new Date(Date.now() + 10 * DAY), remindersSent: "" } });
    assert.ok((await dailyJob()).includes(`reminded business:${b.id} (10d)`));
    assert.equal((await db.business.findUniqueOrThrow({ where: { id: b.id } })).remindersSent, "30,15");
    assert.ok(!(await dailyJob()).some((l) => l.includes(`business:${b.id}`)), "no repeat reminder");
    await db.business.update({ where: { id: b.id }, data: { planExpiresAt: new Date(Date.now() - 3 * DAY) } });
    assert.ok(!(await dailyJob()).includes(`expired business:${b.id}`), "still in grace");
    await db.business.update({ where: { id: b.id }, data: { planExpiresAt: new Date(Date.now() - 8 * DAY) } });
    assert.ok((await dailyJob()).includes(`expired business:${b.id}`));
    assert.equal((await db.business.findUniqueOrThrow({ where: { id: b.id } })).plan, "free");
  } finally {
    await db.invoice.deleteMany({ where: { payment: { businessId: b.id } } });
    await db.payment.deleteMany({ where: { businessId: b.id } });
    await db.business.delete({ where: { id: b.id } });
  }
}

flow().then(() => console.log("payments-check: all passed")).finally(() => db.$disconnect());
