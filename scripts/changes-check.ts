// DASH-05: sensitive edits queue for admin approval on live listings. Run: npx tsx scripts/changes-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { approveChange, basicsFromForm, dismissChange, parseFields, proposeChange, rejectChange } from "../lib/changes";

(async () => {
  const dest = await db.destination.findFirstOrThrow(), [stay, other] = [await db.category.findFirstOrThrow({ where: { groupName: "Stay" } }), await db.category.findFirstOrThrow({ where: { groupName: "Transport" } })];
  const mk = (status: string) => db.business.create({ data: { slug: `chg-${status}-${Date.now().toString(36)}`, name: "Chg Test", description: "d", ownerName: "o", whatsapp: "919876543210", phone: "+919876543210", address: "a", destinationId: dest.id, categoryId: stay.id, status, attrs: '{"x":1}' } });
  const pending = await mk("pending"), live = await mk("approved"), ids = [pending.id, live.id];
  const admin = await db.user.create({ data: { mobile: "9100000096", name: "zzchg admin", isAdmin: true } }), alerts = () => db.inboxItem.count({ where: { userId: admin.id } });
  try {
    // not live yet: applied straight away
    assert.equal(await proposeChange(pending, { name: "New" }), "applied");
    assert.equal((await db.business.findUniqueOrThrow({ where: { id: pending.id } })).name, "New");

    // live: queued, public data unchanged, merges, and putting a value back cancels it
    assert.equal(await proposeChange(live, { name: "Renamed", phone: "+911111111111" }), "queued");
    assert.equal((await db.business.findUniqueOrThrow({ where: { id: live.id } })).name, "Chg Test");
    assert.equal(await alerts(), 1, "a new request alerts admins; an edit applied at once does not");
    assert.equal(await proposeChange(live, { lat: 30.1, lng: 79.1 }), "queued");
    assert.equal(await alerts(), 1, "further edits to a waiting request don't alert again");
    let row = await db.businessChange.findUniqueOrThrow({ where: { businessId: live.id } });
    assert.deepEqual(parseFields(row.fields), { name: "Renamed", phone: "+911111111111", lat: 30.1, lng: 79.1 });
    await proposeChange(live, { phone: live.phone });
    row = await db.businessChange.findUniqueOrThrow({ where: { businessId: live.id } });
    assert.equal("phone" in parseFields(row.fields), false, "reverting a field drops it from the request");
    assert.equal(await proposeChange(live, { name: live.name, lat: null, lng: null }), "same", "undoing everything closes the request");
    assert.equal(await db.businessChange.count({ where: { businessId: live.id } }), 0);
    await proposeChange(live, { name: "Renamed" });

    // reject keeps the reason; a new request replaces the rejected one
    await rejectChange(live.id, "Not your name");
    row = await db.businessChange.findUniqueOrThrow({ where: { businessId: live.id } });
    assert.ok(row.status === "rejected" && row.reason === "Not your name");
    assert.equal(await approveChange(live.id), "Nothing to approve.");
    assert.equal(await proposeChange(live, { categoryId: other.id }), "queued");
    row = await db.businessChange.findUniqueOrThrow({ where: { businessId: live.id } });
    assert.deepEqual(parseFields(row.fields), { categoryId: other.id });
    assert.equal(row.status, "pending");

    // approve: goes live, and a different group clears the old details
    assert.equal(await approveChange(live.id), null);
    const after = await db.business.findUniqueOrThrow({ where: { id: live.id } });
    assert.ok(after.categoryId === other.id && after.attrs === "{}");
    assert.equal(await db.businessChange.count({ where: { businessId: live.id } }), 0);

    // an off category can't be approved; far pin refused
    await proposeChange(after, { categoryId: stay.id });
    await db.category.update({ where: { id: stay.id }, data: { active: false } });
    assert.equal(await approveChange(live.id), "That category is switched off.");
    await db.category.update({ where: { id: stay.id }, data: { active: true } });
    await rejectChange(live.id, "x"); await dismissChange(live.id);
    assert.equal(await db.businessChange.count({ where: { businessId: live.id } }), 0);
    await proposeChange(after, { lat: 10, lng: 10 });
    assert.match((await approveChange(live.id)) ?? "", /60 km/);

    // form validation
    const g = (o: Record<string, string>) => (k: string) => o[k] ?? "";
    assert.equal(typeof (await basicsFromForm(g({ name: "A", address: "b", phone: "123", whatsapp: "9876543210", category: String(stay.id) }))), "string");
    const ok = await basicsFromForm(g({ name: "A", address: "b", phone: "9876543210", whatsapp: "9876543210", category: String(stay.id) }));
    assert.deepEqual(ok, { name: "A", address: "b", phone: "+919876543210", whatsapp: "919876543210", categoryId: stay.id });
  } finally {
    await db.category.update({ where: { id: stay.id }, data: { active: true } });
    await db.businessChange.deleteMany({ where: { businessId: { in: ids } } });
    await db.business.deleteMany({ where: { id: { in: ids } } });
    await db.inboxItem.deleteMany({ where: { text: { startsWith: "Changes waiting for approval: Chg Test" } } });
    await db.user.delete({ where: { id: admin.id } });
  }
  console.log("changes-check ok");
})();
