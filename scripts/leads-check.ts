// Self-check for enquiry follow-through (ENQ-12/13/15, REV-14). Run: npx tsx --env-file=.env scripts/leads-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { attention, myEnquiries, PROMPT, reviewPrompts, setOutcome, STALE_HOURS } from "../lib/leads";

const H = 3600_000, DAY = 24 * H;

async function main() {
  const b = (await db.business.findFirst({ where: { status: "approved", ownerId: { not: null } } }))!;
  const other = (await db.business.findFirst({ where: { status: "approved", id: { not: b.id } } }))!;
  const mobile = "7000000001", u = await db.user.upsert({ where: { mobile }, update: {}, create: { mobile } });
  const now = Date.now(), ids: number[] = [];
  const mk = async (bid: number, ageMs: number, data: Record<string, unknown> = {}, m = mobile) =>
    ids.push((await db.enquiry.create({ data: { ref: `LCHK${now}${ids.length}`, businessId: bid, name: "Check", mobile: m, details: "{}", createdAt: new Date(now - ageMs), ...data } })).id) && ids.at(-1)!;
  try {
    // ENQ-15: New for more than 48 hours shows up; younger, or already handled, doesn't
    const stale = await mk(b.id, (STALE_HOURS + 1) * H), fresh = await mk(b.id, H), handled = await mk(b.id, 3 * DAY, { status: "contacted" });
    let t = await attention(b.id);
    assert.ok(t.stale.some((e) => e.id === stale) && !t.stale.some((e) => e.id === fresh || e.id === handled));
    // ENQ-12: a follow-up due today or overdue shows; one next week doesn't
    await db.enquiry.update({ where: { id: fresh }, data: { followUpAt: new Date(now - H), note: "call back" } });
    await db.enquiry.update({ where: { id: handled }, data: { followUpAt: new Date(now + 7 * DAY) } });
    t = await attention(b.id);
    assert.ok(t.due.some((e) => e.id === fresh) && !t.due.some((e) => e.id === handled));

    // traveller view never carries the business's notes or follow-up date
    const mine = await myEnquiries(mobile);
    assert.ok(mine.length >= 3 && mine.every((e) => !("note" in e) && !("followUpAt" in e)));

    // ENQ-13: only the traveller's own enquiries, only the two answers
    const someoneElse = await mk(b.id, DAY, {}, "7000000002");
    assert.equal((await setOutcome(mobile, someoneElse, "booked")).count, 0, "forged id from another mobile");
    assert.equal((await setOutcome(mobile, stale, "maybe")).count, 0);
    assert.equal((await setOutcome(mobile, stale, "booked")).count, 1);

    // REV-14: prompted 3+ days after an enquiry, within the window; one entry per business
    const names = async () => (await reviewPrompts(u)).map((x) => x.slug);
    assert.deepEqual(await names(), [b.slug], "b has enquiries 3 days and 49h old; only the 3-day one qualifies");
    await mk(other.id, (PROMPT.afterDays + PROMPT.forDays + 1) * DAY); // too old
    await mk(other.id, 2 * DAY); // too new
    assert.ok(!(await names()).includes(other.slug));
    // all of a business's eligible enquiries marked Not booked = no prompt
    await setOutcome(mobile, handled, "not_booked");
    assert.ok(!(await names()).includes(b.slug));
    await setOutcome(mobile, handled, "booked");
    assert.ok((await reviewPrompts(u)).find((x) => x.slug === b.slug)?.booked);
    // already reviewed = no prompt
    const r = await db.review.create({ data: { businessId: b.id, userId: u.id, rating: 5, text: "lead check review text", status: "pending" } });
    assert.ok(!(await names()).includes(b.slug));
    await db.review.delete({ where: { id: r.id } });
    // never for your own business
    assert.equal((await reviewPrompts({ id: b.ownerId!, mobile })).some((x) => x.slug === b.slug), false);
  } finally {
    await db.enquiry.deleteMany({ where: { id: { in: ids } } });
    await db.user.deleteMany({ where: { mobile } });
    await db.$disconnect();
  }
  console.log("leads-check: all passed");
}
main();
