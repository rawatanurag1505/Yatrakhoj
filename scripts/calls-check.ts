// Contact preference: what the dashboard form stores, and that a save without the field leaves it alone. Uses the database:
// npx tsx --env-file=.env scripts/calls-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { saveDetails } from "../lib/details";
import { callsFromForm } from "../lib/hours";

(async () => {
  const form = (f: Record<string, string>) => (k: string) => f[k] ?? "";
  assert.equal(callsFromForm(form({ calls: "any", call_from: "09:00", call_to: "20:00" })), "", "any time ignores the time boxes");
  assert.equal(callsFromForm(form({ calls: "none" })), "none");
  assert.equal(callsFromForm(form({ calls: "between", call_from: "09:00", call_to: "20:00" })), "09:00-20:00");
  for (const [from, to] of [["20:00", "09:00"], ["09:00", "09:00"], ["", ""], ["9", "20:00"], ["09:00", "25:00"]])
    assert.equal(callsFromForm(form({ calls: "between", call_from: from, call_to: to })), null, `${from}-${to} is refused`);
  assert.equal(callsFromForm(form({})), undefined);

  const [category, destination] = [await db.category.findFirstOrThrow(), await db.destination.findFirstOrThrow()];
  const b = await db.business.create({ data: { name: "Zz calls check", slug: `zz-calls-${Date.now()}`, ownerName: "Zz", categoryId: category.id, destinationId: destination.id, description: "test", address: "test", phone: "+919100000001", whatsapp: "919100000002" } });
  try {
    const save = (f: Record<string, string>) => saveDetails(b.id, form(f), () => []);
    const stored = async () => (await db.business.findUniqueOrThrow({ where: { id: b.id } })).calls;
    assert.ok((await save({ calls: "none" })).ok); assert.equal(await stored(), "none");
    assert.ok((await save({})).ok); assert.equal(await stored(), "none", "a form without the field keeps the choice");
    assert.equal((await save({ calls: "between", call_from: "20:00", call_to: "09:00" })).ok, false); assert.equal(await stored(), "none");
    assert.ok((await save({ calls: "any" })).ok); assert.equal(await stored(), "");
  } finally {
    await db.business.delete({ where: { id: b.id } });
    await db.$disconnect();
  }
  console.log("calls-check: all passed");
})();
