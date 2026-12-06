// Self-check for the booking groundwork. Run: npx tsx --env-file=.env scripts/bookings-check.ts
import assert from "node:assert/strict";
import { canMove, freeUnits, isDay, moveBooking, nights, NEXT, setClosed, todayIst } from "../lib/bookings";
import { db } from "../lib/db";

// status machine: terminal states go nowhere, nothing skips ahead
assert.ok(canMove("requested", "confirmed") && canMove("confirmed", "completed") && canMove("confirmed", "cancelled"));
assert.ok(!canMove("requested", "completed") && !canMove("completed", "cancelled") && !canMove("cancelled", "confirmed") && !canMove("x", "confirmed"));
assert.ok(["declined", "cancelled", "completed"].every((s) => NEXT[s].length === 0));

// dates
assert.ok(isDay("2026-12-31") && !isDay("2026-02-30") && !isDay("2026-1-5") && !isDay("tomorrow"));
assert.deepEqual(nights("2026-12-30", "2027-01-02"), ["2026-12-30", "2026-12-31", "2027-01-01"]);
assert.deepEqual(nights("2026-12-05", "2026-12-05"), []);
assert.equal(todayIst(Date.parse("2026-12-05T20:00:00Z")), "2026-12-06", "20:00 UTC is already tomorrow in IST");

async function main() {
  const b = (await db.business.findFirst({ where: { status: "approved" } }))!;
  const u = await db.unit.create({ data: { businessId: b.id, name: "Check room", quantity: 2, pricePaise: 100000 } });
  const book = (checkIn: string, checkOut: string, units = 1, status = "requested") =>
    db.booking.create({ data: { ref: `BCHK${Date.now()}${Math.random()}`, businessId: b.id, unitId: u.id, name: "x", mobile: "7000000031", checkIn, checkOut, guests: 2, units, totalPaise: 1, status } });
  const t = Date.now(), day = (n: number) => todayIst(t + n * 86400_000);
  try {
    assert.equal(await freeUnits(u.id, day(10), day(12)), 2);
    assert.equal(await freeUnits(u.id, day(12), day(10)), 0, "backwards");
    assert.equal(await freeUnits(u.id, "nope", day(10)), 0);

    // a booking holds a unit for its nights only; checkout morning is free again
    const first = await book(day(10), day(12));
    assert.equal(await freeUnits(u.id, day(10), day(12)), 1);
    assert.equal(await freeUnits(u.id, day(12), day(14)), 2, "back-to-back is fine");
    assert.equal(await freeUnits(u.id, day(11), day(13)), 1, "overlap on one night");
    await book(day(11), day(13), 1, "confirmed");
    assert.equal(await freeUnits(u.id, day(11), day(12)), 0, "both units taken on that night");
    assert.equal(await freeUnits(u.id, day(10), day(12)), 0, "the lowest night wins");
    await book(day(10), day(12), 1, "cancelled"); // doesn't hold anything
    assert.equal(await freeUnits(u.id, day(12), day(13)), 1);

    // the status machine is conditional, so a stale click does nothing
    assert.equal(await moveBooking(first.id, "requested", "completed"), false);
    assert.equal(await moveBooking(first.id, "requested", "declined"), true);
    assert.equal(await moveBooking(first.id, "requested", "confirmed"), false, "already moved");
    assert.equal(await freeUnits(u.id, day(11), day(12)), 1, "declined frees the unit (the confirmed one still holds the other)");

    // owner closes dates: quantity 0 beats the usual count; reopening only removes closures; past dates are refused
    assert.equal(await setClosed(u.id, day(20), day(22), true, t), true);
    assert.equal(await freeUnits(u.id, day(20), day(23)), 0);
    assert.equal(await freeUnits(u.id, day(19), day(20)), 2, "night before is open");
    assert.equal(await freeUnits(u.id, day(22), day(23)), 0, "closing is inclusive of the last day");
    assert.equal(await freeUnits(u.id, day(23), day(24)), 2);
    assert.equal(await setClosed(u.id, day(-1), day(2), true, t), false, "past");
    assert.equal(await setClosed(u.id, day(1), day(400), true, t), false, "over a year");
    assert.equal(await setClosed(u.id, day(22), day(20), true, t), false, "backwards");
    await db.unitDay.create({ data: { unitId: u.id, day: day(30), quantity: 1 } }); // reduced, not closed
    await setClosed(u.id, day(20), day(30), false, t);
    assert.equal(await freeUnits(u.id, day(20), day(23)), 2);
    assert.equal(await freeUnits(u.id, day(30), day(31)), 1, "reopen leaves a reduced day alone");

    // deleting a unit removes its calendar; bookings stay with no unit
    await db.unit.delete({ where: { id: u.id } });
    assert.equal(await db.unitDay.count({ where: { unitId: u.id } }), 0);
    assert.ok((await db.booking.findMany({ where: { businessId: b.id, mobile: "7000000031" } })).every((x) => x.unitId === null));
  } finally {
    await db.booking.deleteMany({ where: { mobile: "7000000031" } });
    await db.unit.deleteMany({ where: { id: u.id } });
    await db.$disconnect();
  }
  console.log("bookings-check: all passed");
}
main();
