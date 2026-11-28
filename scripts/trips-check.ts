// Self-check for trip collections (TRV-07): create, save, dedupe, limits, and that one traveller can't touch another's trips.
// Uses the dev DB: two throwaway users, removed at the end. Run: npx tsx --env-file=.env scripts/trips-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { MAX_NAME, myTrips, remove, removeItem, rename, save } from "../lib/trips";

const TAG = Date.now().toString().slice(-8);
const err = (r: unknown) => ("error" in (r as object) ? (r as { error: string }).error : null);

async function main() {
  const [a, b] = await Promise.all([db.user.create({ data: { mobile: `70${TAG}` } }), db.user.create({ data: { mobile: `71${TAG}` } })]);
  const biz = await db.business.findFirstOrThrow({ where: { status: "approved" } }), dest = await db.destination.findFirstOrThrow();
  const pending = await db.business.findFirst({ where: { status: { not: "approved" } } });
  try {
    // a name is required to make a trip; spaces collapse, long names are cut
    assert.match(err(await save(a.id, { name: "  ", kind: "business", refId: biz.id }))!, /name/);
    const r1 = await save(a.id, { name: `  Chopta   -  Dec 2026 ${"x".repeat(100)}`, kind: "business", refId: biz.id });
    assert.ok("trip" in r1);
    const trip = (r1 as { trip: { id: number; name: string } }).trip;
    assert.ok(trip.name.startsWith("Chopta - Dec 2026 x") && trip.name.length === MAX_NAME);

    // businesses and destinations share a trip; saving twice keeps one row
    assert.ok("trip" in (await save(a.id, { tripId: trip.id, kind: "destination", refId: dest.id })));
    await save(a.id, { tripId: trip.id, kind: "business", refId: biz.id });
    assert.equal(await db.tripItem.count({ where: { tripId: trip.id } }), 2);

    // can't save something that doesn't exist or isn't public, or of an unknown kind
    assert.equal(err(await save(a.id, { tripId: trip.id, kind: "business", refId: 999999 })), "That listing isn't available.");
    if (pending) assert.equal(err(await save(a.id, { tripId: trip.id, kind: "business", refId: pending.id })), "That listing isn't available.");
    assert.equal(err(await save(a.id, { tripId: trip.id, kind: "user", refId: a.id })), "Can't save that.");

    // resolved for display
    const [t] = await myTrips(a.id);
    assert.deepEqual(t.items.map((i) => [i.kind, i.entry?.href]), [["business", `/business/${biz.slug}`], ["destination", `/${dest.slug}`]]);

    // another traveller can't read, save into, rename, empty or delete it
    assert.deepEqual(await myTrips(b.id), []);
    assert.equal(err(await save(b.id, { tripId: trip.id, kind: "business", refId: biz.id })), "Trip not found.");
    assert.equal(err(await rename(b.id, trip.id, "mine now")), "Trip not found.");
    assert.equal((await removeItem(b.id, trip.id, t.items[0].id)).count, 0);
    assert.equal((await remove(b.id, trip.id)).count, 0);
    assert.equal(await db.tripItem.count({ where: { tripId: trip.id } }), 2);

    // the owner can
    assert.ok("ok" in (await rename(a.id, trip.id, "Kedarnath - Jun 2027")));
    assert.equal((await removeItem(a.id, trip.id, t.items[0].id)).count, 1);
    assert.equal((await remove(a.id, trip.id)).count, 1);
    assert.equal(await db.tripItem.count({ where: { tripId: trip.id } }), 0, "items go with the trip");
    console.log("trips-check: all passed");
  } finally {
    await db.user.deleteMany({ where: { id: { in: [a.id, b.id] } } }); // trips and items cascade
  }
}
main().finally(() => db.$disconnect());
