import assert from "node:assert/strict";
import { db } from "../lib/db";
import { notify, quietHours, segmentMobiles } from "../lib/notifications";

const M = "7000000002", DAY = 86400_000;
// today's date in IST: rows are stored with the real time, so a fixed date drifts out of the weekly-cap window
const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const noon = new Date(`${today}T12:00:00+05:30`), night = new Date(`${today}T22:00:00+05:30`);
const wa = (dedupe: string, purpose: "alerts" | "marketing" = "alerts") => ({ mobile: M, channel: "whatsapp" as const, purpose, event: "t", dedupe, wa: { template: "yk_update" as const, vars: ["hello"] } });
const rows = (dedupe: string) => db.notification.findMany({ where: { dedupe } });

async function main() {
  const realFetch = globalThis.fetch;
  try {
    // NOT-08 quiet hours edges, IST
    assert.equal(quietHours(new Date("2026-12-01T15:29:00Z")), false); // 20:59
    assert.equal(quietHours(new Date("2026-12-01T15:30:00Z")), true);  // 21:00
    assert.equal(quietHours(new Date("2026-12-01T02:29:00Z")), true);  // 07:59
    assert.equal(quietHours(new Date("2026-12-01T02:30:00Z")), false); // 08:00

    // NOT-03/05: no opt-in, nothing goes out
    assert.equal(await notify(wa("t:a")), "skipped");
    assert.equal((await rows("t:a"))[0].error, "no opt-in");

    // opted in: sent once, and the same dedupe key never sends again (NOT-06)
    await db.optIn.create({ data: { mobile: M, channel: "whatsapp", purpose: "alerts", source: "admin" } });
    assert.equal(await notify(wa("t:a")), "sent");
    assert.equal(await notify(wa("t:a")), "skipped");
    const a = await rows("t:a");
    assert.equal(a.length, 1);
    assert.equal(a[0].status, "sent");

    // alerts opt-in does not cover offers
    assert.equal(await notify(wa("t:m0", "marketing"), noon), "skipped");

    // offers: need their own opt-in, no quiet hours, one a week
    await db.optIn.create({ data: { mobile: M, channel: "whatsapp", purpose: "marketing", source: "admin" } });
    assert.equal(await notify(wa("t:m1", "marketing"), night), "skipped");
    assert.equal((await rows("t:m1"))[0].error, "quiet hours");
    assert.equal(await notify(wa("t:m2", "marketing"), noon), "sent");
    assert.equal(await notify(wa("t:m3", "marketing"), noon), "skipped");
    assert.equal((await rows("t:m3"))[0].error, "weekly cap");
    assert.equal(await notify(wa("t:m4", "marketing"), new Date(noon.getTime() + 8 * DAY)), "sent"); // a week later, at noon IST (Date.now() made this fail in the evening: quiet hours)

    // provider refusal is logged as failed, then a retry with the same key sends and fixes the row
    process.env.WA_ACCESS_TOKEN = "x"; process.env.WA_PHONE_NUMBER_ID = "1";
    globalThis.fetch = (async () => new Response(JSON.stringify({ error: { code: 131030, message: "not allowed" } }), { status: 400 })) as typeof fetch;
    assert.equal(await notify(wa("t:f")), "failed");
    assert.match((await rows("t:f"))[0].error!, /131030/);
    let body = "";
    globalThis.fetch = (async (_u: unknown, init?: RequestInit) => { body = String(init?.body); return new Response(JSON.stringify({ messages: [{ id: "wamid.1" }] })); }) as typeof fetch;
    assert.equal(await notify(wa("t:f")), "sent");
    const f = await rows("t:f");
    assert.equal(f.length, 1);
    assert.equal(f[0].externalId, "wamid.1");
    const sent = JSON.parse(body);
    assert.equal(sent.to, "91" + M);
    assert.equal(sent.template.name, "yk_update");
    assert.equal(sent.template.components[0].parameters[0].text, "hello");

    // NOT-09 segments
    const owner = await db.user.findFirst({ where: { businesses: { some: { status: "approved" } } }, include: { businesses: { take: 1 } } });
    assert.ok(owner);
    assert.ok((await segmentMobiles("owners")).includes(owner.mobile));
    const b = owner.businesses[0], before = { plan: b.plan, planExpiresAt: b.planExpiresAt };
    await db.business.update({ where: { id: b.id }, data: { plan: "starter", planExpiresAt: new Date(Date.now() + 10 * DAY) } });
    assert.ok((await segmentMobiles("expiring30")).includes(owner.mobile));
    await db.business.update({ where: { id: b.id }, data: before });
    const dest = await db.destination.findUniqueOrThrow({ where: { id: b.destinationId } });
    const e = await db.enquiry.create({ data: { ref: "NTEST", businessId: b.id, name: "T", mobile: M, details: "{}", source: "direct" } });
    assert.ok((await segmentMobiles(`travellers:${dest.slug}`)).includes(M));
    await db.enquiry.delete({ where: { id: e.id } });
    assert.deepEqual(await segmentMobiles("nonsense"), []);
    console.log("notify-check: all passed");
  } finally {
    globalThis.fetch = realFetch;
    await db.notification.deleteMany({ where: { mobile: M } });
    await db.optIn.deleteMany({ where: { mobile: M } });
    await db.enquiry.deleteMany({ where: { ref: "NTEST" } });
  }
}
main().finally(() => db.$disconnect());
