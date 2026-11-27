// Self-check for Section 14 counting rules. Run: npx tsx --env-file=.env scripts/analytics-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { counts, device, isBot, istDay, range, record } from "../lib/analytics";

const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 Safari/604.1";
// IST day boundary: 18:29 UTC is still today, 18:30 UTC is tomorrow
assert.equal(istDay(Date.parse("2026-11-27T18:29:00Z")), "2026-11-27");
assert.equal(istDay(Date.parse("2026-11-27T18:30:00Z")), "2026-11-28");
assert.deepEqual(range(7, 0, Date.parse("2026-11-27T06:00:00Z")), { from: "2026-11-21", to: "2026-11-27" });
assert.deepEqual(range(7, 7, Date.parse("2026-11-27T06:00:00Z")), { from: "2026-11-14", to: "2026-11-20" }, "previous period");
assert.ok(isBot("Googlebot/2.1") && isBot("") && isBot("curl/8.0") && !isBot(UA));
assert.equal(device(UA), "mobile");

async function main() {
  const sid = `check-${Date.now()}`, b = await db.business.findFirstOrThrow({ where: { status: "approved" } });
  const who = { sid, ua: UA, userId: null, isAdmin: false, teamOf: new Set<number>() };
  const t0 = Date.parse("2026-11-27T06:00:00Z"), today = { from: "2026-11-27", to: "2026-11-27" };
  try {
    // a view counts once per session per day, however often the page loads
    assert.equal(await record([{ type: "profile_view", businessId: b.id }], who, t0), 1);
    assert.equal(await record([{ type: "profile_view", businessId: b.id }], who, t0 + 3600_000), 0);
    assert.equal(await record([{ type: "profile_view", businessId: b.id }], who, t0 + 86400_000), 1, "next day counts again");
    // clicks: one per 30 s window
    assert.equal(await record([{ type: "call_click", businessId: b.id }, { type: "call_click", businessId: b.id }], who, t0), 1);
    assert.equal(await record([{ type: "call_click", businessId: b.id }], who, t0 + 31_000), 1);
    // impressions fan out per card with positions; unknown types are ignored
    assert.equal(await record([{ type: "search_impression", businessIds: [b.id, 999999] }, { type: "plan_purchased", businessId: b.id }], who, t0), 2);
    const imp = await db.event.findFirstOrThrow({ where: { sessionId: sid, type: "search_impression", businessId: 999999 } });
    assert.equal(JSON.parse(imp.props).position, 2);
    // excluded: bots, admins, the business's own team
    assert.equal(await record([{ type: "whatsapp_click", businessId: b.id }], { ...who, ua: "Googlebot" }, t0), 0);
    assert.equal(await record([{ type: "whatsapp_click", businessId: b.id }], { ...who, isAdmin: true }, t0), 0);
    assert.equal(await record([{ type: "whatsapp_click", businessId: b.id }], { ...who, teamOf: new Set([b.id]) }, t0), 0);

    const c = await counts(b.id, today);
    assert.ok(c.profile_view >= 1 && c.call_click >= 2);
  } finally {
    await db.event.deleteMany({ where: { sessionId: sid } });
  }
}
main().then(() => console.log("analytics-check: all passed")).finally(() => db.$disconnect());
