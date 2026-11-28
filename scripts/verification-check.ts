// Self-check for business verification (VER-05..10). Run: npx tsx --env-file=.env scripts/verification-check.ts
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

process.env.DOCS_KEY ||= randomBytes(32).toString("base64");

async function main() {
  const { db } = await import("../lib/db");
  const v = await import("../lib/verification");
  const DAY = 86400_000;

  // only PDF and the three image types, judged by content
  const pdf = Buffer.from("%PDF-1.7\n test"), png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]);
  assert.equal(v.sniff(pdf), "application/pdf");
  assert.equal(v.sniff(png), "image/png");
  assert.equal(v.sniff(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>")), null);
  assert.equal(v.sniff(Buffer.from("<!doctype html><script>x</script>")), null);

  // stored encrypted, read back intact, tampering refused
  const name = await v.storeDoc(pdf), at = path.join(v.DIR, name);
  assert.ok(!readFileSync(at).includes(Buffer.from("%PDF")), "not plain on disk");
  assert.deepEqual(await v.readDoc(name), pdf);
  const raw = readFileSync(at); raw[raw.length - 1] ^= 1; writeFileSync(at, raw);
  await assert.rejects(v.readDoc(name));
  await v.removeDoc(name);

  // category list: own lines win, else group default
  assert.deepEqual(v.requiredDocs({ docs: " A \n\nB", groupName: "Stay" }), ["A", "B"]);
  assert.ok(v.requiredDocs({ docs: "", groupName: "Transport" }).includes("Commercial permit"));

  const b = (await db.business.findFirst({ where: { status: "approved", verifiedUntil: null }, include: { category: true } }))!;
  const kinds = v.requiredDocs(b.category), files: string[] = [];
  const doc = async (kind: string, data: Record<string, unknown> = {}) => {
    const file = await v.storeDoc(pdf); files.push(file);
    return db.verificationDoc.create({ data: { businessId: b.id, kind, file, mime: "application/pdf", ...data } });
  };
  try {
    // grant refused until every required kind is accepted and a location method is given
    await doc(kinds[0], { status: "accepted" });
    assert.match((await v.grant(b.id, 0, "maps", "n"))!, /Still needed/);
    for (const k of kinds.slice(1)) await doc(k, { status: "accepted", expiresAt: new Date(Date.now() + 400 * DAY) });
    assert.match((await v.grant(b.id, 0, "teleport", "n"))!, /location/);
    assert.equal(await v.grant(b.id, 0, "maps", "check"), null);
    let nb = await db.business.findUniqueOrThrow({ where: { id: b.id } });
    assert.ok(v.isVerified(nb));
    assert.ok(!v.isVerified(nb, new Date(nb.verifiedUntil!.getTime() + 1)), "lapses after a year by itself");

    // ending (suspension) clears the badge but keeps the history row
    await v.endVerification(b.id, "Suspended: test");
    nb = await db.business.findUniqueOrThrow({ where: { id: b.id } });
    assert.ok(!v.isVerified(nb));
    const hist = await db.verification.findMany({ where: { businessId: b.id } });
    assert.equal(hist.length, 1); assert.equal(hist[0].endReason, "Suspended: test");

    // an accepted document past its expiry ends a fresh verification (verificationJob runs inside dailyJob)
    assert.equal(await v.grant(b.id, 0, "photo", "again"), null);
    const later = new Date(Date.now() + 401 * DAY);
    await v.verificationJob(later); // not dailyJob: a future date there would expire real plans
    nb = await db.business.findUniqueOrThrow({ where: { id: b.id } });
    assert.ok(!nb.verifiedUntil);
    assert.match((await db.verification.findFirstOrThrow({ where: { businessId: b.id }, orderBy: { id: "desc" } })).endReason!, /Document expired|re-verification due/);

    // retention: an old rejected file is deleted from disk; its row stays
    const rej = await doc("Old", { status: "rejected", reviewedAt: new Date(Date.now() - 100 * DAY) });
    await v.verificationJob();
    assert.equal((await db.verificationDoc.findUniqueOrThrow({ where: { id: rej.id } })).file, null);
    assert.ok(!existsSync(path.join(v.DIR, rej.file!)));
  } finally {
    await db.verificationDoc.deleteMany({ where: { businessId: b.id } });
    await db.verification.deleteMany({ where: { businessId: b.id } });
    await db.business.update({ where: { id: b.id }, data: { verifiedAt: null, verifiedUntil: null } });
    for (const f of files) await v.removeDoc(f);
    await db.$disconnect();
  }
  console.log("verification-check: all passed");
}
main();
