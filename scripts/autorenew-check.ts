// Self-check for auto-renewal (PAY-15): webhook handling only, never calls Razorpay.
// Uses the dev DB: a throwaway business, removed at the end. Run: npx tsx --env-file=.env scripts/autorenew-check.ts
import assert from "node:assert/strict";
import { handleSubscriptionEvent, renewalTotal } from "../lib/autorenew";
import { db } from "../lib/db";
import { dailyJob } from "../lib/payments";

const DAY = 86400_000, TAG = Date.now().toString(36);
const ev = (event: string, sub: string, pay?: { id: string; amount: number }) => ({ event, payload: { subscription: { entity: { id: sub } }, ...(pay ? { payment: { entity: pay } } : {}) } });

async function main() {
  delete process.env.RAZORPAY_KEY_ID; // keeps dailyJob's reconciliation (network) off
  const src = await db.business.findFirstOrThrow(), plan = await db.plan.findUniqueOrThrow({ where: { key: "starter" } });
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _id, slug, claimToken, referralCode, autoRenewSubId, ...rest } = src;
  const exp = new Date(Date.now() + 2 * DAY), sub = `sub_${TAG}`;
  const b = await db.business.create({ data: { ...rest, slug: `autorenew-check-${TAG}`, plan: "starter", planExpiresAt: exp, remindersSent: "", autoRenewSubId: sub, autoRenewPlan: "starter", autoRenewStatus: "created" } });
  const status = async () => (await db.business.findUniqueOrThrow({ where: { id: b.id } }));
  try {
    assert.equal(renewalTotal(50000), 59000);
    assert.deepEqual(await handleSubscriptionEvent(ev("subscription.activated", "sub_nope")), { ignored: "unknown subscription" });
    assert.deepEqual(await handleSubscriptionEvent({ event: "payment.captured" }), { ignored: "payment.captured" });

    await handleSubscriptionEvent(ev("subscription.authenticated", sub));
    assert.equal((await status()).autoRenewStatus, "authenticated");

    // while the mandate will charge, the daily job doesn't nag about renewing
    await dailyJob();
    assert.equal((await status()).remindersSent, "", "no reminder while auto-renewal is on");

    // the charge: renews from the current expiry, creates a paid payment and an invoice at list price
    const total = renewalTotal(plan.pricePaise), charge = { id: `pay_${TAG}`, amount: total };
    const r = await handleSubscriptionEvent(ev("subscription.charged", sub, charge));
    assert.ok("paymentId" in r);
    const after = await status(), p = await db.payment.findUniqueOrThrow({ where: { razorpayPaymentId: charge.id }, include: { invoice: true } });
    assert.equal(after.autoRenewStatus, "active");
    assert.ok(after.planExpiresAt!.getTime() > exp.getTime() + 300 * DAY, "extended by a full term from the old expiry");
    assert.deepEqual([p.status, p.kind, p.amountPaise, p.totalPaise, p.discountPaise], ["paid", "renewal", plan.pricePaise, total, 0]);
    assert.ok(p.invoice, "invoice issued");
    assert.equal(JSON.parse(p.invoice!.data).total, total);

    // Razorpay retries: nothing is renewed twice
    assert.deepEqual(await handleSubscriptionEvent(ev("subscription.charged", sub, charge)), { ok: true, duplicate: true });
    assert.equal((await status()).planExpiresAt!.getTime(), after.planExpiresAt!.getTime());
    assert.equal(await db.payment.count({ where: { businessId: b.id } }), 1);

    // price changed after opt-in: what was charged is what is recorded
    const odd = await handleSubscriptionEvent(ev("subscription.charged", sub, { id: `pay2_${TAG}`, amount: 11800 }));
    assert.ok("paymentId" in odd);
    const p2 = await db.payment.findUniqueOrThrow({ where: { razorpayPaymentId: `pay2_${TAG}` } });
    assert.deepEqual([p2.amountPaise, p2.taxPaise, p2.totalPaise], [10000, 1800, 11800]);

    // failed charges halt it, and the reminders come back
    await handleSubscriptionEvent(ev("subscription.halted", sub));
    assert.equal((await status()).autoRenewStatus, "halted");
    await db.business.update({ where: { id: b.id }, data: { planExpiresAt: new Date(Date.now() + 2 * DAY) } });
    await dailyJob();
    assert.notEqual((await status()).remindersSent, "", "reminders resume once the mandate is not live");

    // a cancelled mandate stays cancelled when a late event arrives
    await handleSubscriptionEvent(ev("subscription.cancelled", sub));
    await handleSubscriptionEvent(ev("subscription.activated", sub));
    assert.equal((await status()).autoRenewStatus, "cancelled");
    console.log("autorenew-check: all passed");
  } finally {
    await db.invoice.deleteMany({ where: { payment: { businessId: b.id } } });
    await db.payment.deleteMany({ where: { businessId: b.id } });
    await db.notification.deleteMany({ where: { dedupe: { contains: `renewal:${b.id}:` } } }).catch(() => {});
    await db.business.delete({ where: { id: b.id } });
  }
}
main().finally(() => db.$disconnect());
