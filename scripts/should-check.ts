// Completeness, seasonal closure, duplicates and CSV import, redirect paths, role scoping, saved hearts, invoice company settings.
// Run: npx tsx scripts/should-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { closure, monthsFrom } from "../lib/closure";
import { completeness } from "../lib/completeness";
import { duplicatesOf, importListings, nameKey } from "../lib/listings";
import { company } from "../lib/payments";
import { isPath } from "../lib/redirects";
import { scopeOf } from "../lib/roles";
import { savedIds, toggleSaved } from "../lib/trips";

(async () => {
  const empty = { id: 1, description: "", priceFrom: null, lat: null, hours: "", attrs: "{}", faqs: "", website: null, photos: 0 };
  assert.equal(completeness(empty).percent, 0);
  assert.equal(completeness(empty).todo[0].label, "Add at least 3 photos");
  const full = completeness({ ...empty, description: "x".repeat(100), priceFrom: 1, lat: 30, hours: '{"mon":"24h"}', attrs: '{"a":1}', faqs: "q | a", website: "https://x.in", photos: 3 });
  assert.ok(full.percent === 100 && full.todo.length === 0);

  const jan = new Date("2026-01-15T00:00:00Z"), edge = new Date("2026-01-31T20:00:00Z"); // already February in India
  assert.equal(monthsFrom(["2", "13", "1", "2", "x"]), "1,2");
  assert.equal(closure({ closedMonths: "1", tempClosed: false }, jan), "Closed for the season");
  assert.equal(closure({ closedMonths: "1", tempClosed: false }, edge), null);
  assert.equal(closure({ closedMonths: "", tempClosed: true }, jan), "Temporarily closed");
  assert.equal(closure({ closedMonths: "", tempClosed: false }, jan), null);

  assert.ok(isPath("/old-name") && isPath("/a/b"));
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "old", "/a b"]) assert.ok(!isPath(bad), bad);
  assert.equal(scopeOf({ isAdmin: true, adminRole: { areas: "", destinations: "1" } }), null);
  assert.equal(scopeOf({ isAdmin: false, adminRole: { areas: "approvals", destinations: "" } }), null);
  assert.deepEqual(scopeOf({ isAdmin: false, adminRole: { areas: "approvals", destinations: "3,4" } }), [3, 4]);

  assert.equal(nameKey("Himalayan View Home-Stay"), nameKey("himalayan view homestay"));
  const dest = await db.destination.findFirstOrThrow(), cat = await db.category.findFirstOrThrow({ where: { active: true } });
  const head = "name,owner,mobile,category,destination,address\n", row = (name: string, mobile: string) => `${name},Owner,${mobile},${cat.slug},${dest.slug},Main road\n`;
  const before = await db.setting.findMany({ where: { key: { startsWith: "company." } } });
  const user = await db.user.create({ data: { mobile: "9300000001" } });
  try {
    const r = await importListings(head + row("Zz Import One", "9300000011") + row("Zz Import One", "9300000012") + row("Zz Two", "9300000011") + row("Zz Bad", "12") + "Zz No Cat,O,9300000013,nope,x,a\n");
    assert.equal(r.added, 1);
    assert.equal(r.skipped.length, 4);
    assert.ok(r.skipped[0].startsWith("line 3:") && r.skipped[0].includes("already listed"), r.skipped[0]);
    const made = await db.business.findFirstOrThrow({ where: { name: "Zz Import One" } });
    assert.ok(made.status === "pending" && made.ownerId === null && made.whatsapp === "919300000011");
    assert.equal((await duplicatesOf(made)).length, 0, "not a duplicate of itself");

    assert.equal(await toggleSaved(user.id, made.id), false, "a listing that isn't live can't be saved");
    const live = await db.business.findFirstOrThrow({ where: { status: "approved" } });
    assert.equal(await toggleSaved(user.id, live.id), true);
    assert.ok((await savedIds(user.id)).has(live.id));
    assert.equal(await toggleSaved(user.id, live.id), false);
    assert.equal((await savedIds(user.id)).size, 0);

    await db.setting.upsert({ where: { key: "company.prefix" }, create: { key: "company.prefix", value: "AB" }, update: { value: "AB" } });
    await db.setting.upsert({ where: { key: "company.name" }, create: { key: "company.name", value: "Test Co" }, update: { value: "Test Co" } });
    const co = await company();
    assert.ok(co.prefix === "AB" && co.seller.name === "Test Co" && co.seller.stateCode);
    await db.setting.update({ where: { key: "company.prefix" }, data: { value: "bad prefix!" } });
    assert.equal((await company()).prefix, "YK");
  } finally {
    await db.setting.deleteMany({ where: { key: { startsWith: "company." } } });
    for (const s of before) await db.setting.create({ data: { key: s.key, value: s.value } });
    await db.business.deleteMany({ where: { name: { in: ["Zz Import One", "Zz Two", "Zz Bad"] } } });
    await db.user.delete({ where: { id: user.id } });
  }
  console.log("should-check ok");
})();
