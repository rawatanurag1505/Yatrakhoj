// Self-check for promotion requests (PROMO-13). Run: npx tsx --env-file=.env scripts/promotions-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { MAX_OPEN, requestPromotion, updatePromotion } from "../lib/promotions";

async function main() {
  const [b, other] = await db.business.findMany({ where: { status: "approved" }, take: 2, orderBy: { id: "asc" } });
  const exec = await db.user.upsert({ where: { mobile: "7000000021" }, update: {}, create: { mobile: "7000000021", isSales: true } });
  const sales = { id: exec.id, isAdmin: false }, admin = { id: 1, isAdmin: true };
  const prevOwner = b.createdById, prem = { id: b.id, plan: "premium" }, ok = { budget: 5000, note: "More bookings in May" };
  const mine = await db.campaign.create({ data: { businessId: b.id, name: "Check", code: `pc${Date.now()}` } });
  const theirs = await db.campaign.create({ data: { businessId: other.id, name: "Check", code: `pd${Date.now()}` } });
  try {
    assert.match((await requestPromotion({ id: b.id, plan: "business" }, 1, ok))!, /Premium/);
    for (const budget of [0, -5, 1.5, 1_000_001, NaN]) assert.ok(await requestPromotion(prem, 1, { ...ok, budget }), `budget ${budget}`);
    assert.ok(await requestPromotion(prem, 1, { ...ok, note: "short" }));
    assert.match((await requestPromotion(prem, 1, { ...ok, campaignId: theirs.id }))!, /isn't yours/);
    assert.equal(await requestPromotion(prem, 1, { ...ok, campaignId: mine.id }), null);
    for (let i = 1; i < MAX_OPEN; i++) assert.equal(await requestPromotion(prem, 1, ok), null);
    assert.match((await requestPromotion(prem, 1, ok))!, /already have/);
    const [first] = await db.promoRequest.findMany({ where: { businessId: b.id }, orderBy: { id: "asc" } });
    assert.equal(first.campaignId, mine.id);

    // sales only handle their own accounts; bad statuses change nothing; closing one frees a slot
    await db.business.update({ where: { id: b.id }, data: { createdById: null } });
    assert.equal(await updatePromotion(sales, first.id, "done", "x"), 0);
    await db.business.update({ where: { id: b.id }, data: { createdById: exec.id } });
    assert.equal(await updatePromotion(sales, first.id, "paid", "x"), 0);
    assert.equal(await updatePromotion(sales, first.id, "done", "  Ran on Instagram, 4 days  "), 1);
    const r = await db.promoRequest.findUniqueOrThrow({ where: { id: first.id } });
    assert.ok(r.status === "done" && r.reply === "Ran on Instagram, 4 days" && r.handledById === exec.id);
    assert.equal(await updatePromotion(admin, first.id, "in_progress", ""), 1, "admins handle any");
    await updatePromotion(admin, first.id, "declined", "");
    assert.equal(await requestPromotion(prem, 1, ok), null);
  } finally {
    await db.promoRequest.deleteMany({ where: { businessId: b.id } });
    await db.campaign.deleteMany({ where: { id: { in: [mine.id, theirs.id] } } });
    await db.business.update({ where: { id: b.id }, data: { createdById: prevOwner } });
    await db.user.deleteMany({ where: { mobile: "7000000021" } });
    await db.$disconnect();
  }
  console.log("promotions-check: all passed");
}
main();
