// Self-check for featured/sponsored placements (FEAT-05..09). Run: npx tsx --env-file=.env scripts/placements-check.ts
import assert from "node:assert/strict";
import { record } from "../lib/analytics";
import { db } from "../lib/db";
import { overlapping, placed, rotate, scopeOf } from "../lib/placements";

const H = 3600_000;
assert.deepEqual([0, 1, 2].map((h) => rotate([1, 2, 3], h * H)[0]), [1, 2, 3], "each listing leads once per cycle");
assert.deepEqual(rotate([], 5 * H), []);

async function main() {
  const [a, b, c] = await db.business.findMany({ where: { status: "approved", plan: "free" }, take: 3, orderBy: { id: "asc" } });
  const day = 86400_000, now = Date.now(), d = (n: number) => new Date(now + n * day);
  const mk = (businessId: number, slot: string, from: number, to: number, x: { destinationId: number | null; categoryId: number | null } = { destinationId: null, categoryId: null }) =>
    db.placement.create({ data: { businessId, slot, ...x, startsAt: d(from), endsAt: d(to), note: "check", createdById: 0 } });
  const ids: number[] = [], sid = `pchk-${now}`;
  try {
    ids.push((await mk(a.id, "home", -1, 5)).id, (await mk(b.id, "home", 2, 9)).id, (await mk(c.id, "home", -9, -2)).id);
    // only live placements show; scheduled and ended don't
    assert.deepEqual((await placed("home")).map((x) => x.id), [a.id]);
    // capacity counts date overlap only
    assert.equal(await overlapping("home", scopeOf("home", a), d(3), d(4)), 2);
    assert.equal(await overlapping("home", scopeOf("home", a), d(10), d(12)), 0);
    // search slot only for listings in the results
    ids.push((await mk(b.id, "search", -1, 3)).id);
    assert.deepEqual((await placed("search", { among: [a.id] })).length, 0);
    assert.deepEqual((await placed("search", { among: [a.id, b.id] })).map((x) => x.id), [b.id]);
    // FEAT-08: a Premium listing gets its category slot without a booking
    await db.business.update({ where: { id: c.id }, data: { plan: "premium" } });
    assert.ok((await placed("category", { destinationId: c.destinationId, categoryId: c.categoryId })).some((x) => x.id === c.id));
    // FEAT-09: the same listing in two slots counts once in each, not once overall
    const who = { sid, ua: "Mozilla/5.0 (iPhone) Mobile", userId: null, isAdmin: false, teamOf: new Set<number>() };
    assert.equal(await record([{ type: "placement_impression", businessIds: [a.id], props: { slot: "home" } }, { type: "placement_impression", businessIds: [a.id], props: { slot: "search" } }, { type: "placement_impression", businessIds: [a.id], props: { slot: "home" } }], who), 2);
  } finally {
    await db.business.update({ where: { id: c.id }, data: { plan: "free" } });
    await db.placement.deleteMany({ where: { id: { in: ids } } });
    await db.event.deleteMany({ where: { sessionId: sid } });
  }
}
main().then(() => console.log("placements-check: all passed")).finally(() => db.$disconnect());
