// Rate limits, review reports, removal reasons, lead history, plan limits, slug redirects, custom periods, invoice PDF.
// Run: npx tsx scripts/gaps-check.ts
import assert from "node:assert/strict";
import { customRange } from "../lib/analytics";
import { indexFor, savePost } from "../lib/blog";
import { db } from "../lib/db";
import { invoicePdf } from "../lib/invoice";
import { updateLead } from "../lib/leads";
import { limit } from "../lib/limit";
import { planLimits } from "../lib/limits";
import { addPhotos, removePhoto } from "../lib/media";
import { failPayment } from "../lib/payments";
import { numberProven } from "../lib/proven";
import { changeSlug } from "../lib/redirects";
import { reportReviewBy } from "../lib/reviews";
import { ownBusinesses } from "../lib/session";
import sharp from "sharp";

(async () => {
  const owner = await db.user.create({ data: { mobile: "9300000031" } }), admin = await db.user.create({ data: { mobile: "9300000032", isAdmin: true } });
  const dest = await db.destination.findFirstOrThrow(), cat = await db.category.findFirstOrThrow();
  const b = await db.business.create({ data: { slug: "zz-gap-one", name: "Zz Gap", description: "", ownerName: "Z", whatsapp: "919300000031", phone: "+919300000031", address: "x", destinationId: dest.id, categoryId: cat.id, ownerId: owner.id, status: "approved" } });
  const plan = await db.plan.findUniqueOrThrow({ where: { key: "free" } });
  let post = 0;
  try {
    assert.ok((await limit("zz:test", 2, 60_000)) && (await limit("zz:test", 2, 60_000)) && !(await limit("zz:test", 2, 60_000)));

    const proven = { mobile: owner.mobile, mobileVerifiedAt: new Date() }, other = { mobile: "9000000000", mobileVerifiedAt: new Date() };
    assert.ok(numberProven(b, proven) && !numberProven(b, owner), "only a code-proven number counts");
    assert.ok(!numberProven(b, other) && numberProven({ ...b, verifiedMobile: b.whatsapp }, other));

    const review = await db.review.create({ data: { businessId: b.id, userId: owner.id, rating: 2, text: "x".repeat(60), status: "published" } });
    assert.equal(await reportReviewBy(admin.id, review.id, "nonsense"), "Choose a reason.");
    await reportReviewBy(admin.id, review.id, "Offensive language");
    await reportReviewBy(admin.id, review.id, "Offensive language");
    const r = await db.review.findUniqueOrThrow({ where: { id: review.id } });
    assert.ok(r.reports === 1 && r.reportNote === "Offensive language", "one report per traveller");

    const jpg = await sharp({ create: { width: 900, height: 700, channels: 3, background: "#333" } }).jpeg().toBuffer();
    assert.ok((await addPhotos(owner, b.id, [new File([new Uint8Array(jpg)], "a.jpg", { type: "image/jpeg" })])).ok);
    const photo = await db.photo.findFirstOrThrow({ where: { businessId: b.id } });
    assert.ok(!(await removePhoto(admin, b.id, photo.id)).ok, "an admin has to say why");
    assert.ok((await removePhoto(admin, b.id, photo.id, "Not this property")).ok);
    assert.ok(await db.inboxItem.findFirst({ where: { userId: owner.id, text: { contains: "Not this property" } } }));

    const lead = await db.enquiry.create({ data: { ref: "ZZGAP1", businessId: b.id, name: "T", mobile: "9300000033", details: "{}" } });
    const stranger = { ...owner, id: -1 }; // RBAC-04: the same scope the lead list and leads.csv use
    assert.ok(!(await updateLead(stranger, lead.id, { status: "spam" })));
    assert.ok(!(await db.business.findFirst({ where: { id: b.id, ...ownBusinesses(stranger, "enquiries") } })));
    await updateLead(owner, lead.id, { status: "contacted" });
    await updateLead(owner, lead.id, { status: "contacted" });
    const log = await db.auditLog.findMany({ where: { target: `enquiry:${lead.id}`, action: "lead.status" } });
    assert.ok(log.length === 1 && log[0].actorId === owner.id && log[0].detail === "new -> contacted");

    await db.plan.update({ where: { key: "free" }, data: { photos: 7 } });
    assert.equal((await planLimits("free")).photos, 7);
    assert.equal((await planLimits("premium")).videos, (await db.plan.findUniqueOrThrow({ where: { key: "premium" } })).videos ?? 20);

    const pay = await db.payment.create({ data: { businessId: b.id, plan: "starter", kind: "new", amountPaise: 100, taxPaise: 18, totalPaise: 118, method: "razorpay", createdById: owner.id, status: "created" } });
    await failPayment({ id: pay.id }, "Card declined");
    await failPayment({ id: pay.id }, "again");
    assert.equal(await db.inboxItem.count({ where: { userId: owner.id, text: { contains: "didn't go through" } } }), 1);

    assert.equal(await changeSlug(b.id, "Zz Gap Two"), null);
    assert.equal(await changeSlug(b.id, "zz-gap-three"), null);
    assert.equal((await db.redirect.findUniqueOrThrow({ where: { from: "/business/zz-gap-one" } })).to, "/business/zz-gap-three", "no chains");
    assert.equal(await changeSlug(b.id, "zz-gap-one"), null);
    assert.ok(!(await db.redirect.findUnique({ where: { from: "/business/zz-gap-one" } })), "a live address doesn't redirect");

    assert.deepEqual(customRange("2026-03-01", "2026-03-10"), { from: "2026-03-01", to: "2026-03-10", days: 10, prev: { from: "2026-02-19", to: "2026-02-28" } });
    assert.ok(!customRange("2026-03-10", "2026-03-01") && !customRange("", "2026-03-01"));

    post = (await savePost(null, { title: "Zz Gap post", slug: "zz-gap-post", excerpt: "", body: "x", destinationId: null, status: "review", publishedAt: null, tags: "a, b, a" }, admin.id))!.id;
    assert.equal((await db.post.findUniqueOrThrow({ where: { id: post } })).tags, "a,b");
    assert.ok(!(await indexFor("en", new Date(Date.now() + 1000))).some((p) => p.id === post), "in review stays hidden");

    const data = JSON.stringify({ seller: { name: "S", gstin: "", address: "A", stateCode: "05" }, buyer: { name: "B (x)", owner: "O", address: "C", gstin: null, stateCode: "05" }, line: { description: "Plan", sac: "1", taxable: 100 }, cgst: 9, sgst: 9, igst: 0, tax: 18, total: 118, method: "upi", reference: null });
    const out = invoicePdf({ number: "YK2627-000001", issuedAt: new Date(), data }, 0).toString("latin1");
    assert.ok(out.startsWith("%PDF") && out.includes("YK2627-000001") && out.includes("Rs 1.18"));
  } finally {
    await db.plan.update({ where: { key: "free" }, data: { photos: plan.photos } });
    if (post) await db.post.delete({ where: { id: post } });
    await db.redirect.deleteMany({ where: { from: { startsWith: "/business/zz-gap" } } });
    await db.hit.deleteMany({ where: { OR: [{ key: "zz:test" }, { key: { startsWith: `review-report:${admin.id}` } }] } });
    await db.payment.deleteMany({ where: { businessId: b.id } });
    await db.enquiry.deleteMany({ where: { businessId: b.id } });
    await db.review.deleteMany({ where: { businessId: b.id } });
    await db.inboxItem.deleteMany({ where: { userId: { in: [owner.id, admin.id] } } });
    await db.auditLog.deleteMany({ where: { actorId: { in: [owner.id, admin.id] } } });
    await db.business.delete({ where: { id: b.id } });
    await db.user.deleteMany({ where: { id: { in: [owner.id, admin.id] } } });
  }
  console.log("gaps-check ok");
})();
