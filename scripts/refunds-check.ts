// Self-check for refunds (security audit R1-R7). Razorpay is stubbed, nothing leaves the machine.
// Throwaway rows, removed at the end. Run: npx tsx --env-file=.env scripts/refunds-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { activate, createPayment, handleRefundEvent, refund } from "../lib/payments";

const TAG = Date.now().toString().slice(-8);
const DAY = 86400_000;

let reply: "ok" | "refused" | "silent" = "ok";
const calls: string[] = [];
globalThis.fetch = (async (url: string) => {
  calls.push(url);
  if (reply === "silent") throw new Error("network");
  return reply === "ok" ? Response.json({ id: "rfnd" }) : Response.json({ error: { description: "not enough balance" } }, { status: 400 });
}) as typeof fetch;

async function main() {
  const src = await db.business.findFirstOrThrow();
  const admin = await db.user.findFirstOrThrow({ where: { isAdmin: true } });
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _id, slug: _slug, claimToken, referralCode, autoRenewSubId, ...rest } = src;
  const mk = (n: string) => db.business.create({ data: { ...rest, slug: `refund-check-${n}-${TAG}`, ownerId: null, plan: "free", planExpiresAt: null, autoRenewStatus: "", autoRenewPlan: null } });
  const b = await mk("a"), referrer = await mk("b");
  const get = () => db.business.findUniqueOrThrow({ where: { id: b.id } });
  const row = (id: number) => db.payment.findUniqueOrThrow({ where: { id } });
  const buy = async (plan: string, online = false) => {
    const r = await createPayment(b.id, plan, "upi", admin.id, null);
    if (!("payment" in r) || !r.payment) throw new Error("error" in r ? r.error : "no payment");
    await activate(r.payment.id);
    if (online) await db.payment.update({ where: { id: r.payment.id }, data: { method: "razorpay", razorpayPaymentId: `pay_${r.payment.id}_${TAG}` } });
    return row(r.payment.id);
  };
  const near = (a: Date, want: number) => assert.ok(Math.abs(a.getTime() - want) < 3 * DAY, `${a.toISOString()} is not near ${new Date(want).toISOString()}`);
  try {
    // R7: approving only works on a payment waiting for approval
    const open = await createPayment(b.id, "starter", "razorpay", admin.id, null);
    assert.ok("payment" in open && open.payment);
    assert.equal(await activate(open.payment!.id, { approvedById: admin.id }), null);
    assert.equal((await get()).plan, "free");

    // R5: a referrer's credit is spent by a renewal and comes back when that renewal is refunded
    const first = await buy("starter");
    await db.referral.create({ data: { referrerId: b.id, referredId: referrer.id, status: "earned" } });
    const renewal = await buy("starter", true);
    assert.equal(renewal.referralCredits, 1);

    // R6: not a number
    await assert.rejects(refund(renewal.id, NaN), /between/);
    assert.equal(calls.length, 0);

    // a clear refusal releases the amount; no answer holds it
    reply = "refused";
    await assert.rejects(refund(renewal.id, 100), /balance/);
    assert.equal((await row(renewal.id)).refundedPaise, 0);
    reply = "silent";
    await assert.rejects(refund(renewal.id, 100), /held/);
    assert.equal((await row(renewal.id)).refundedPaise, 100);
    await db.payment.update({ where: { id: renewal.id }, data: { refundedPaise: 0 } });

    // R1: two full refunds at once pay out once
    reply = "ok";
    calls.length = 0;
    const both = await Promise.allSettled([refund(renewal.id, renewal.totalPaise), refund(renewal.id, renewal.totalPaise)]);
    assert.equal(both.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(calls.length, 1);

    // R3: refunding the renewal takes back its months only
    assert.equal((await get()).plan, "starter");
    near((await get()).planExpiresAt!, Date.now() + 365 * DAY);
    assert.equal((await db.referral.findFirstOrThrow({ where: { referrerId: b.id } })).status, "earned");

    // refunding an upgrade goes back to the plan before it
    const upgrade = await buy("growth");
    const expiry = (await get()).planExpiresAt!.getTime();
    await refund(upgrade.id, upgrade.totalPaise);
    assert.equal((await get()).plan, "starter");
    assert.equal((await get()).planExpiresAt!.getTime(), expiry);

    // a renewal of the upgraded plan survives refunding the upgrade, and an admin is told to look
    const up2 = await buy("growth");
    await buy("growth");
    await refund(up2.id, up2.totalPaise);
    assert.equal((await get()).plan, "growth");
    assert.equal(await db.inboxItem.count({ where: { userId: admin.id, text: { startsWith: `Upgrade payment #${up2.id} ` } } }), 1);

    // already on Free with a live mandate: any full refund still cancels it
    const old = await buy("growth");
    await db.business.update({ where: { id: b.id }, data: { plan: "free", planExpiresAt: null, autoRenewStatus: "active", autoRenewPlan: "growth" } });
    await refund(old.id, old.totalPaise);
    assert.equal((await get()).autoRenewStatus, "cancelled");

    // a payment from a term that already ran out takes nothing from the current one
    await db.payment.update({ where: { id: first.id }, data: { paidAt: new Date(Date.now() - 800 * DAY) } });
    await db.business.update({ where: { id: b.id }, data: { plan: "free", planExpiresAt: null } });
    await db.business.update({ where: { id: b.id }, data: { autoRenewStatus: "" } });
    const current = await buy("starter");
    await refund(first.id, first.totalPaise);
    near((await get()).planExpiresAt!, Date.now() + 365 * DAY);

    // R2 + R4: a refund made at Razorpay arrives by webhook, once or twice, and stops auto-renewal when nothing is left
    await db.payment.updateMany({ where: { businessId: b.id, id: { not: current.id }, status: "paid" }, data: { status: "refunded" } }); // only this one is left
    await db.business.update({ where: { id: b.id }, data: { autoRenewStatus: "active", autoRenewPlan: "starter" } });
    await db.payment.update({ where: { id: current.id }, data: { method: "razorpay", razorpayPaymentId: `pay_${current.id}_${TAG}` } });
    const hook = { id: `pay_${current.id}_${TAG}`, amount_refunded: current.totalPaise };
    await handleRefundEvent("refund.processed", hook);
    await handleRefundEvent("refund.processed", hook);
    assert.equal((await row(current.id)).status, "refunded");
    const end = await get();
    assert.equal(end.plan, "free");
    assert.equal(end.autoRenewStatus, "cancelled");
    assert.deepEqual(await handleRefundEvent("refund.processed", { id: "pay_unknown" }), { ignored: "unknown payment" });
    console.log("refunds-check: all passed");
  } finally {
    await db.referral.deleteMany({ where: { referrerId: b.id } });
    await db.invoice.deleteMany({ where: { payment: { businessId: b.id } } });
    await db.payment.deleteMany({ where: { businessId: b.id } });
    await db.business.deleteMany({ where: { id: { in: [b.id, referrer.id] } } });
    await db.$disconnect();
  }
}
main();
