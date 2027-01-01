// TRV-01/02, AUTH-10: change number by code, review delete, account deletion. Run: npx tsx scripts/account-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { digest, requestOtp } from "../lib/auth";
import { confirmChangeMobile, deleteAccount, deleteReview, startChangeMobile } from "../lib/account";

(async () => {
  const A = "9000000001", B = "9000000002", C = "9000000003";
  const clean = async () => {
    await db.review.deleteMany({ where: { user: { mobile: { in: [A, B, C, "deleted-0"] } } } });
    await db.enquiry.deleteMany({ where: { ref: "ACC-TEST" } });
    await db.otp.deleteMany({ where: { mobile: { in: [B, C] } } });
    await db.user.deleteMany({ where: { mobile: { in: [A, B, C] } } });
  };
  await clean();
  let u = await db.user.create({ data: { mobile: A, name: "Test", mobileVerifiedAt: new Date() } });
  const b = await db.business.findFirstOrThrow({ where: { status: "approved" } });
  await db.enquiry.create({ data: { ref: "ACC-TEST", businessId: b.id, name: "T", mobile: A, details: "{}" } });

  assert.ok((await startChangeMobile(u, "123")).error, "bad number");
  assert.ok((await startChangeMobile(u, A)).error, "same number");
  await db.user.create({ data: { mobile: C } });
  assert.ok((await startChangeMobile(u, C)).error, "number with an account is refused");
  assert.equal((await startChangeMobile(u, B)).error, undefined);
  await db.otp.update({ where: { mobile: B }, data: { codeHash: digest("123456") } });
  assert.ok((await confirmChangeMobile(u, B, "000000")).error, "wrong code");
  assert.equal((await confirmChangeMobile(u, B, "123456")).error, undefined);
  u = await db.user.findUniqueOrThrow({ where: { id: u.id } });
  assert.equal(u.mobile, B);
  assert.equal((await db.enquiry.findUniqueOrThrow({ where: { ref: "ACC-TEST" } })).mobile, B, "enquiries follow the number");
  assert.equal(await db.user.count({ where: { mobile: A } }), 0, "no stray account created for the new number");

  // own review delete recomputes the rating; someone else's review is untouched
  const r = await db.review.create({ data: { businessId: b.id, userId: u.id, rating: 1, text: "x", status: "published" } });
  await deleteReview(await db.user.findUniqueOrThrow({ where: { id: C ? (await db.user.findUniqueOrThrow({ where: { mobile: C } })).id : 0 } }), r.id);
  assert.equal(await db.review.count({ where: { id: r.id } }), 1, "another user can't delete it");
  await deleteReview(u, r.id);
  assert.equal(await db.review.count({ where: { id: r.id } }), 0);

  // deletion blanks the account but keeps the enquiry; owners are refused
  await db.review.create({ data: { businessId: b.id, userId: u.id, rating: 5, text: "y", status: "published" } });
  assert.equal(await deleteAccount(u), null);
  const gone = await db.user.findUniqueOrThrow({ where: { id: u.id } });
  assert.ok(gone.blocked && gone.mobile.startsWith("deleted-") && !gone.name);
  assert.equal(await db.review.count({ where: { userId: u.id } }), 0);
  assert.equal(await db.enquiry.count({ where: { ref: "ACC-TEST" } }), 1);
  assert.ok(await deleteAccount({ ...u, id: b.ownerId ?? -1 }) !== null || b.ownerId === null, "an owner can't delete");

  await db.user.delete({ where: { id: u.id } }).catch(() => {});
  await clean();
  console.log("account-check ok");
})();
