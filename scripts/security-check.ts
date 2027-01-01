// Self-check for the access, payment and review rules fixed after the 2027-01 security audit.
// Throwaway rows, removed at the end. Run: npx tsx --env-file=.env scripts/security-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { checkOtp, checkPassword, digest, hashPassword, requestOtp, verifyOtp } from "../lib/auth";
import { confirmChangeMobile, deleteReview } from "../lib/account";
import { grantTeam } from "../lib/roles";
import { limit } from "../lib/limit";
import { activate, createPayment, refund } from "../lib/payments";
import { postReview } from "../lib/reviews";

const TAG = Date.now().toString().slice(-8);
const DAY = 86400_000;

async function main() {
  const src = await db.business.findFirstOrThrow();
  const admin = await db.user.findFirstOrThrow({ where: { isAdmin: true } });
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _id, slug: _slug, claimToken, referralCode, autoRenewSubId, ...rest } = src;
  const b = await db.business.create({ data: { ...rest, slug: `sec-check-${TAG}`, status: "approved", ownerId: null, plan: "free", planExpiresAt: null } });
  const mobile = `61${TAG}`;
  const code = await db.coupon.create({ data: { code: `SEC${TAG}`, kind: "percent", value: 20, createdBy: admin.id } });
  try {
    // a number typed at sign-up: the first SMS code puts the earlier holder out
    const squatter = await db.user.create({ data: { mobile, email: `sec${TAG}@example.com`, passwordHash: hashPassword("password123") } });
    await db.session.create({ data: { id: `sec-${TAG}`, userId: squatter.id, expiresAt: new Date(Date.now() + DAY) } });
    assert.ok((await requestOtp(mobile)).ok);
    await db.otp.update({ where: { mobile }, data: { codeHash: digest("123456") } });
    const proven = await verifyOtp(mobile, "123456");
    assert.ok(proven.ok && proven.value.mobileVerifiedAt && !proven.value.passwordHash && !proven.value.email);
    assert.equal(await db.session.count({ where: { userId: squatter.id } }), 0);

    // parallel wrong codes are each counted; after five the right one is refused too
    await db.otp.deleteMany({ where: { mobile } });
    await requestOtp(mobile);
    await db.otp.update({ where: { mobile }, data: { codeHash: digest("123456") } });
    await Promise.all(Array.from({ length: 12 }, () => checkOtp(mobile, "000000")));
    assert.equal((await db.otp.findUniqueOrThrow({ where: { mobile } })).failCount, 5);
    assert.equal((await checkOtp(mobile, "123456")).ok, false);

    // a parallel burst can't beat a limit
    const burst = await Promise.all(Array.from({ length: 20 }, () => limit(`sec:${TAG}`, 5, 60_000)));
    assert.ok(burst.filter(Boolean).length <= 5);

    // an upgrade priced for one term can't be applied to another
    const pay = async (plan: string, coupon = "") => {
      const r = await createPayment(b.id, plan, "upi", admin.id, null, { coupon });
      if (!("payment" in r) || !r.payment) throw new Error("error" in r ? r.error : "no payment");
      return r.payment;
    };
    await activate((await pay("starter")).id);
    const upgrade = await pay("premium");
    await activate((await pay("starter")).id); // renewed in between
    assert.equal(await activate(upgrade.id), null);
    assert.equal((await db.payment.findUniqueOrThrow({ where: { id: upgrade.id } })).status, "unapplied");
    assert.equal((await db.business.findUniqueOrThrow({ where: { id: b.id } })).plan, "starter");
    await activate(upgrade.id); // a second delivery of the same payment
    assert.equal(await db.inboxItem.count({ where: { userId: admin.id, text: `Payment #${upgrade.id} was received but not applied. Refund it.` } }), 1);
    await assert.rejects(refund(upgrade.id, 100), /full amount/);
    await refund(upgrade.id, upgrade.totalPaise);
    assert.equal((await db.business.findUniqueOrThrow({ where: { id: b.id } })).plan, "starter", "returning it keeps the plan");
    assert.ok(await activate((await pay("growth")).id), "a fresh upgrade still works");

    // one coupon, two orders: only the first to be paid gets it
    const first = await pay("growth", code.code);
    await db.payment.update({ where: { id: first.id }, data: { status: "failed" } });
    const second = await pay("growth", code.code);
    assert.ok(await activate(second.id));
    assert.equal(await activate(first.id), null);

    // editing doesn't get a rejected review past the moderator, and deleting doesn't either
    const user = await db.user.create({ data: { mobile: `62${TAG}` } });
    const review = await db.review.create({ data: { businessId: b.id, userId: user.id, rating: 1, text: "x".repeat(60), status: "rejected", reports: 3 } });
    const again = await postReview(user, { slug: b.slug, rating: 5, text: "A lovely stay with a view of the mountains, would go back again soon.", get: () => undefined, files: [], ip: "", ua: "" });
    assert.ok("published" in again && !again.published);
    const row = await db.review.findUniqueOrThrow({ where: { id: review.id } });
    assert.ok(row.status === "pending" && row.reports === 3);
    await db.review.update({ where: { id: review.id }, data: { status: "rejected" } });
    await deleteReview(user, review.id);
    assert.equal(await db.review.count({ where: { id: review.id } }), 1);
    // a number change leaves another number's enquiries alone unless a code had proven the old one
    await db.enquiry.create({ data: { ref: `SEC${TAG}`, businessId: b.id, name: "T", mobile: `62${TAG}`, details: "{}" } });
    await requestOtp(`63${TAG}`);
    await db.otp.update({ where: { mobile: `63${TAG}` }, data: { codeHash: digest("123456") } });
    assert.equal((await confirmChangeMobile(user, `63${TAG}`, "123456")).error, undefined);
    assert.equal((await db.enquiry.findUniqueOrThrow({ where: { ref: `SEC${TAG}` } })).mobile, `62${TAG}`);

    // sales or verifier access on an unproven number, codes off: only with a new password
    process.env.OTP_ENABLED = "0";
    const typed = await db.user.create({ data: { mobile: `64${TAG}`, passwordHash: hashPassword("password123") } });
    assert.ok(await grantTeam(typed.id, "isVerifier", true));
    assert.equal(await grantTeam(typed.id, "isVerifier", true, "a-new-long-password"), null);
    assert.ok(!checkPassword("password123", (await db.user.findUniqueOrThrow({ where: { id: typed.id } })).passwordHash));
    console.log("security-check: all passed");
  } finally {
    await db.enquiry.deleteMany({ where: { businessId: b.id } });
    await db.invoice.deleteMany({ where: { payment: { businessId: b.id } } });
    await db.payment.deleteMany({ where: { businessId: b.id } });
    await db.review.deleteMany({ where: { businessId: b.id } });
    await db.coupon.delete({ where: { id: code.id } });
    await db.business.delete({ where: { id: b.id } });
    await db.user.deleteMany({ where: { mobile: { in: [mobile, `62${TAG}`, `63${TAG}`, `64${TAG}`] } } });
    await db.otp.deleteMany({ where: { mobile: { in: [mobile, `63${TAG}`] } } });
    await db.hit.deleteMany({ where: { key: `sec:${TAG}` } });
    await db.$disconnect();
  }
}
main();
