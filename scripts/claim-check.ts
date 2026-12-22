// Self-check for public business claims (BIZ-11). Run: npx tsx --env-file=.env scripts/claim-check.ts
import assert from "node:assert/strict";
import { decideClaim, requestClaim } from "../lib/claim";
import { db } from "../lib/db";

async function main() {
  const dest = (await db.destination.findFirst())!, cat = (await db.category.findFirst())!;
  const mk = (mobile: string) => db.user.upsert({ where: { mobile }, update: {}, create: { mobile } });
  const [owner, other] = [await mk("7000000011"), await mk("7000000012")];
  const b = await db.business.create({ data: { slug: `claim-check-${Date.now()}`, name: "Claim check", description: "x", ownerName: "x", whatsapp: "917000000011", phone: "", address: "x",
    status: "approved", destinationId: dest.id, categoryId: cat.id, claimToken: `cc${Date.now()}` } });
  const get = () => db.business.findUniqueOrThrow({ where: { id: b.id } });
  const admin = await mk("7000000013"), alerts = () => db.inboxItem.count({ where: { userId: admin.id } });
  await db.user.update({ where: { id: admin.id }, data: { isAdmin: true } });
  try {
    assert.equal(await requestClaim(other, b.id), false, "wrong number");
    assert.equal(await requestClaim(owner, b.id), true);
    assert.equal(await requestClaim(owner, b.id), true, "asking again is fine");
    assert.equal(await alerts(), 1, "one alert per claim, none for a refused or repeated one");
    // someone else holding the number can't replace a waiting claim (e.g. listed phone vs WhatsApp)
    await db.business.update({ where: { id: b.id }, data: { phone: "+917000000012" } });
    assert.equal(await requestClaim(other, b.id), false);
    assert.equal((await get()).claimById, owner.id);

    assert.equal(await decideClaim(b.id, other.id, true), false, "stale admin form for another claimant");
    assert.equal(await decideClaim(b.id, owner.id, false), true);
    assert.equal((await get()).claimById, null);
    // rejected: the other listed number may now ask; approval hands over and kills the sales claim link
    assert.equal(await requestClaim(other, b.id), true);
    assert.equal(await decideClaim(b.id, other.id, true), true);
    const after = await get();
    assert.ok(after.ownerId === other.id && after.claimById === null && after.claimToken === null);
    assert.equal(await requestClaim(owner, b.id), false, "owned listings can't be claimed");
    assert.equal(await decideClaim(b.id, other.id, true), false, "double approve");
  } finally {
    await db.business.delete({ where: { id: b.id } });
    await db.inboxItem.deleteMany({ where: { text: "Ownership claim waiting for approval: Claim check" } });
    await db.user.deleteMany({ where: { mobile: { in: ["7000000011", "7000000012", "7000000013"] } } });
    await db.$disconnect();
  }
  console.log("claim-check: all passed");
}
main();
