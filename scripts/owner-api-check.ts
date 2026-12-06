// Self-check for the shared owner-side functions behind the dashboard and /api/v1/me/businesses: updateLead, replyToReview, saveDetails.
// Throwaway users and enquiry, restored at the end. Run: npx tsx --env-file=.env scripts/owner-api-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { saveDetails } from "../lib/details";
import { updateLead } from "../lib/leads";
import { replyToReview } from "../lib/reviews";

const TAG = Date.now().toString().slice(-8);

async function main() {
  const [owner, staff, other] = await Promise.all(["73", "74", "75"].map((p) => db.user.create({ data: { mobile: `${p}${TAG}` } })));
  const b = await db.business.findFirstOrThrow({ where: { status: "approved" }, include: { category: true } });
  const was = { ownerId: b.ownerId, priceFrom: b.priceFrom, priceTo: b.priceTo, lat: b.lat, lng: b.lng, nameHi: b.nameHi, descriptionHi: b.descriptionHi, attrs: b.attrs };
  await db.business.update({ where: { id: b.id }, data: { ownerId: owner.id } });
  const e = await db.enquiry.create({ data: { ref: `T${TAG}`, businessId: b.id, name: "T", mobile: "9000000000", details: "{}" } });
  const r = await db.review.create({ data: { businessId: b.id, userId: other.id, rating: 5, text: "x".repeat(30), status: "published" } });
  try {
    // leads: owner changes status, note and follow-up; bad status, strangers and the wrong business change nothing
    const at = new Date("2027-01-05T10:00:00+05:30");
    assert.ok(await updateLead(owner, e.id, { status: "contacted", note: `  call back ${"x".repeat(2000)}`, followUpAt: at }));
    let row = await db.enquiry.findUniqueOrThrow({ where: { id: e.id } });
    assert.equal(row.status, "contacted"); assert.equal(row.note.length, 1000); assert.equal(+row.followUpAt!, +at);
    assert.ok(await updateLead(owner, e.id, { followUpAt: null }));
    row = await db.enquiry.findUniqueOrThrow({ where: { id: e.id } });
    assert.equal(row.followUpAt, null); assert.equal(row.status, "contacted", "clearing the date leaves the rest");
    assert.equal(await updateLead(owner, e.id, { status: "nonsense" }), false);
    assert.equal(await updateLead(owner, e.id, {}), false, "nothing to change");
    assert.equal(await updateLead(other, e.id, { status: "lost" }), false, "a stranger");
    assert.equal(await updateLead(owner, e.id, { status: "lost" }, b.id + 999), false, "wrong business in the path");
    await db.businessStaff.create({ data: { businessId: b.id, userId: staff.id, perms: "photos" } });
    assert.equal(await updateLead(staff, e.id, { status: "lost" }), false, "staff without the enquiries permission");
    await db.businessStaff.update({ where: { businessId_userId: { businessId: b.id, userId: staff.id } }, data: { perms: "enquiries,reviews" } });
    assert.ok(await updateLead(staff, e.id, { status: "booked" }), "staff with it");

    // replies: owner and staff with reviews can; a stranger can't; empty removes it
    assert.ok(await replyToReview(owner, r.id, "  Thank you!  "));
    assert.equal((await db.review.findUniqueOrThrow({ where: { id: r.id } })).reply, "Thank you!");
    assert.equal(await replyToReview(other, r.id, "mine now"), false);
    assert.ok(await replyToReview(staff, r.id, ""));
    assert.equal((await db.review.findUniqueOrThrow({ where: { id: r.id } })).reply, null);

    // details: validation messages, and a good save stores everything
    const form = (o: Record<string, string>) => [(k: string) => o[k] ?? "", () => [] as string[]] as const;
    assert.equal((await saveDetails(b.id, ...form({ priceFrom: "900", priceTo: "500", pin: "" }))).ok, false);
    assert.equal((await saveDetails(b.id, ...form({ priceFrom: "900", pin: "10, 10" }))).ok, false, "pin far from the destination");
    const d = await db.destination.findUniqueOrThrow({ where: { id: b.destinationId } });
    const ok = await saveDetails(b.id, ...form({ priceFrom: "900", priceTo: "1500", pin: `${d.lat}, ${d.lng}`, nameHi: "नमस्ते", descriptionHi: "" }));
    assert.equal(ok.ok, true);
    const after = await db.business.findUniqueOrThrow({ where: { id: b.id } });
    assert.equal(after.priceFrom, 900); assert.equal(after.priceTo, 1500); assert.equal(after.nameHi, "नमस्ते"); assert.equal(after.descriptionHi, null);
  } finally {
    await db.review.deleteMany({ where: { id: r.id } });
    await db.enquiry.deleteMany({ where: { id: e.id } });
    await db.businessStaff.deleteMany({ where: { businessId: b.id, userId: staff.id } });
    await db.business.update({ where: { id: b.id }, data: was });
    await db.user.deleteMany({ where: { id: { in: [owner.id, staff.id, other.id] } } });
    await db.$disconnect();
  }
  console.log("owner-api-check ok");
}
main();
