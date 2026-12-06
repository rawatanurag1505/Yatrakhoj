// Self-check for Hindi listing text. Run: npx tsx --env-file=.env scripts/hindi-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { ds, nm } from "../lib/i18n";

const b = { name: "Kedar Camps", nameHi: "केदार कैंप", description: "Tents by the river", descriptionHi: "नदी किनारे टेंट" };
assert.equal(nm("hi", b), "केदार कैंप");
assert.equal(ds("hi", b), "नदी किनारे टेंट");
assert.equal(nm("en", b), "Kedar Camps");
assert.equal(ds("en", b), "Tents by the river");
// nothing written, or only blanks: English shows
for (const empty of [null, undefined, ""]) {
  assert.equal(nm("hi", { ...b, nameHi: empty }), "Kedar Camps");
  assert.equal(ds("hi", { ...b, descriptionHi: empty }), "Tents by the river");
}

async function main() {
  const x = (await db.business.findFirst({ where: { status: "approved" } }))!;
  try {
    await db.business.update({ where: { id: x.id }, data: { nameHi: "परीक्षण होमस्टे", descriptionHi: "परीक्षण" } });
    // the same query shape search uses finds it by its Hindi name
    const hit = await db.business.findFirst({ where: { id: x.id, OR: [{ name: { contains: "परीक्षण" } }, { nameHi: { contains: "परीक्षण" } }] } });
    assert.ok(hit);
  } finally {
    await db.business.update({ where: { id: x.id }, data: { nameHi: x.nameHi, descriptionHi: x.descriptionHi } });
    await db.$disconnect();
  }
  console.log("hindi-check: all passed");
}
main();
