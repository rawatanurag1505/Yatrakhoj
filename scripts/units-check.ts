// Self-check for lib/units.ts (rooms/vehicles and closed dates).
// Throwaway users; the business is borrowed and restored. Run: npx tsx --env-file=.env scripts/units-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { todayIst } from "../lib/bookings";
import { addUnit, closeDates, listUnits, MAX_UNITS, removeUnit } from "../lib/units";

const TAG = Date.now().toString().slice(-8);
const plus = (n: number) => new Date(Date.parse(`${todayIst()}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
const ok = { name: "Deluxe", capacity: 2, quantity: 3, rupees: 1500 };

async function main() {
  const [owner, staff, other] = await Promise.all(["79", "80", "81"].map((p) => db.user.create({ data: { mobile: `${p}${TAG}` } })));
  const stay = await db.business.findFirstOrThrow({ where: { status: "approved", category: { groupName: "Stay" } } });
  const food = await db.business.findFirst({ where: { status: "approved", category: { groupName: "Food" } } });
  const was = { ownerId: stay.ownerId };
  await db.business.update({ where: { id: stay.id }, data: { ownerId: owner.id } });
  const kept = await db.unit.findMany({ where: { businessId: stay.id }, include: { days: true } }); // put back whatever was there
  await db.unit.deleteMany({ where: { businessId: stay.id } });
  try {
    // validation and who may touch units
    for (const bad of [{ ...ok, name: "  " }, { ...ok, capacity: 0 }, { ...ok, capacity: 51 }, { ...ok, quantity: 501 }, { ...ok, rupees: 0 }, { ...ok, rupees: 1.5 }, { ...ok, rupees: NaN }])
      assert.equal((await addUnit(owner, stay.id, bad)).ok, false, JSON.stringify(bad));
    assert.equal((await addUnit(other, stay.id, ok)).notFound, true, "a stranger");
    await db.businessStaff.create({ data: { businessId: stay.id, userId: staff.id, perms: "photos,enquiries,reviews" } });
    assert.equal((await addUnit(staff, stay.id, ok)).notFound, true, "staff can't manage units");
    if (food) { const fo = await db.business.findUniqueOrThrow({ where: { id: food.id } }); await db.business.update({ where: { id: food.id }, data: { ownerId: owner.id } }); assert.equal((await addUnit(owner, food.id, ok)).notFound, true, "food has no units"); await db.business.update({ where: { id: food.id }, data: { ownerId: fo.ownerId } }); }
    assert.equal(await db.unit.count({ where: { businessId: stay.id } }), 0, "refusals save nothing");

    // add, list in rupees <-> paise, limit
    const added = await addUnit(owner, stay.id, { ...ok, name: "  Deluxe double  " });
    assert.ok(added.ok && added.id);
    const [u] = (await listUnits(owner, stay.id))!;
    assert.equal(u.name, "Deluxe double"); assert.equal(u.pricePaise, 150000); assert.equal(u.quantity, 3);
    assert.equal(await listUnits(other, stay.id), null);
    for (let i = 1; i < MAX_UNITS; i++) await db.unit.create({ data: { businessId: stay.id, name: `U${i}`, pricePaise: 100 } });
    assert.match((await addUnit(owner, stay.id, ok)).message, new RegExp(`${MAX_UNITS} types`));
    await db.unit.deleteMany({ where: { businessId: stay.id, id: { not: added.id } } });

    // closing and reopening dates
    assert.equal((await closeDates(owner, stay.id, added.id!, plus(-1), plus(1), false)).ok, false, "past dates");
    assert.equal((await closeDates(owner, stay.id, added.id!, "soon", "", false)).ok, false, "not a date");
    assert.equal((await closeDates(owner, stay.id, added.id!, plus(5), plus(3), false)).ok, false, "to before from");
    assert.equal((await closeDates(other, stay.id, added.id!, plus(3), "", false)).notFound, true);
    assert.ok((await closeDates(owner, stay.id, added.id!, plus(3), plus(5), false)).ok);
    assert.ok((await closeDates(owner, stay.id, added.id!, plus(9), "", false)).ok, "one night: to defaults to from");
    assert.deepEqual((await listUnits(owner, stay.id))![0].days.map((d) => d.day), [plus(3), plus(4), plus(5), plus(9)]);
    assert.ok((await closeDates(owner, stay.id, added.id!, plus(4), plus(4), true)).ok, "reopen one night");
    assert.deepEqual((await listUnits(owner, stay.id))![0].days.map((d) => d.day), [plus(3), plus(5), plus(9)]);

    // removing a unit takes its dates with it
    assert.equal((await removeUnit(other, stay.id, added.id!)).notFound, true);
    assert.equal((await removeUnit(owner, stay.id, 999999)).notFound, true);
    assert.ok((await removeUnit(owner, stay.id, added.id!)).ok);
    assert.equal(await db.unitDay.count({ where: { unitId: added.id } }), 0);
  } finally {
    await db.unit.deleteMany({ where: { businessId: stay.id } });
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- id is dropped so the row is recreated with a new one
    for (const { days, id: _id, ...k } of kept) await db.unit.create({ data: { ...k, days: { create: days.map(({ day, quantity }) => ({ day, quantity })) } } });
    await db.businessStaff.deleteMany({ where: { businessId: stay.id, userId: staff.id } });
    await db.business.update({ where: { id: stay.id }, data: was });
    await db.user.deleteMany({ where: { id: { in: [owner.id, staff.id, other.id] } } });
    await db.$disconnect();
  }
  console.log("units-check ok");
}
main();
