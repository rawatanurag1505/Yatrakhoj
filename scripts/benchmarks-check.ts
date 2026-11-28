// Self-check for category benchmarks (ANL-06): the ranking maths, and that peers come only from the same category, approved
// listings with enough traffic. Uses the dev DB: a throwaway category and businesses, removed at the end.
// Run: npx tsx --env-file=.env scripts/benchmarks-check.ts
import assert from "node:assert/strict";
import { benchmarkConfig, benchmarks, DEFAULTS, FLOOR_PEERS, gapText, rank } from "../lib/benchmarks";
import { istDay } from "../lib/analytics";
import { db } from "../lib/db";
import { analyticsPdf } from "../lib/report";
import { summaryText } from "../lib/summary";

const TAG = Date.now().toString(36), day = istDay(Date.now()), r = { from: day, to: day }, yday = istDay(Date.now() - 86400_000), prev = { from: yday, to: yday };

async function main() {
  // pure ranking
  assert.deepEqual(rank(0.5, [0.1, 0.2, 0.3, 0.4]), { median: null, ahead: null, verdict: null }, `fewer than ${DEFAULTS.minPeers} peers: nothing shown`);
  assert.deepEqual(rank(null, [1, 2, 3, 4, 5]), { median: null, ahead: null, verdict: null }, "no data of your own");
  assert.deepEqual(rank(0.2, [0.02, 0.04, 0.06, 0.08, 0.1, 0.12]), { median: 0.07, ahead: 100, verdict: "above" });
  assert.equal(rank(0.07, [0.02, 0.04, 0.06, 0.08, 0.1, 0.12]).verdict, "in line");
  assert.equal(rank(0.07, [0.07, 0.07, 0.07, 0.07, 0.07]).verdict, "in line");
  assert.deepEqual(rank(0.01, [0.02, 0.04, 0.06, 0.08, 0.1]), { median: 0.06, ahead: 0, verdict: "below" });
  assert.equal(rank(0.065, [0.04, 0.06, 0.06, 0.08, 0.1]).ahead, 60);

  const src = await db.business.findFirstOrThrow();
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _id, slug, claimToken, referralCode, autoRenewSubId, ...rest } = src;
  const cat = await db.category.create({ data: { slug: `bench-${TAG}`, name: "Bench", groupName: "Stay" } }), other = await db.category.create({ data: { slug: `bench2-${TAG}`, name: "Bench2", groupName: "Stay" } });
  const ids: number[] = [];
  const mk = async (n: number, o: { categoryId?: number; status?: string; views: number; wa: number; search?: number }) => {
    const b = await db.business.create({ data: { ...rest, slug: `bench-${TAG}-${n}`, categoryId: o.categoryId ?? cat.id, status: o.status ?? "approved", plan: "free", planExpiresAt: null, remindersSent: "" } });
    ids.push(b.id);
    const ev = (type: string, k: number) => Array.from({ length: k }, (_, i) => ({ type, businessId: b.id, day, sessionId: `${TAG}${n}${i}`, dedupe: `${TAG}-${b.id}-${type}-${i}`, device: "desktop" }));
    await db.event.createMany({ data: [...ev("profile_view", o.views), ...ev("whatsapp_click", o.wa), ...ev("search_impression", o.search ?? 0)] });
    return b;
  };
  try {
    const me = await mk(0, { views: 100, wa: 20, search: 200 });
    for (const [i, wa] of [2, 4, 6, 8, 10].entries()) await mk(i + 1, { views: 100, wa });
    // none of these may count: another category, not approved, too little traffic to give a rate
    await mk(7, { categoryId: other.id, views: 100, wa: 100 }); await mk(8, { status: "pending", views: 100, wa: 100 }); await mk(9, { views: 5, wa: 5 });

    // yesterday (the "previous period"): I converted 10%, the same peers 2-10%, so I was 4.0 points above the median then
    const evY = (n: number, id: number, type: string, k: number) => Array.from({ length: k }, (_, i) => ({ type, businessId: id, day: yday, sessionId: `${TAG}y${n}${i}`, dedupe: `${TAG}-y-${id}-${type}-${i}`, device: "desktop" }));
    await db.event.createMany({ data: [evY(0, ids[0], "profile_view", 100), evY(0, ids[0], "whatsapp_click", 10), ...[2, 4, 6, 8, 10].flatMap((wa, i) => [evY(i + 1, ids[i + 1], "profile_view", 100), evY(i + 1, ids[i + 1], "whatsapp_click", wa)])].flat() });
    const rows = await benchmarks(me, r, prev), by = Object.fromEntries(rows.map((x) => [x.key, x]));
    assert.equal(by.view_to_whatsapp.you, 0.2);
    assert.equal(by.view_to_whatsapp.median, 0.06, "median of the five real peers only");
    assert.equal(by.view_to_whatsapp.ahead, 100);
    assert.equal(by.view_to_whatsapp.verdict, "above");
    assert.equal(by.view_to_whatsapp.peers, 5, "how many similar listings it is based on");
    assert.deepEqual([by.view_to_whatsapp.gap, by.view_to_whatsapp.prevGap], [14, 4], "20% vs 6% now, 10% vs 6% last period");
    assert.equal(gapText(by.view_to_whatsapp as never), "+14.0 points vs the median, was +4.0 last period");
    assert.equal(by.search_to_view.gap, null);
    assert.equal(by.search_to_view.you, 0.5, "100 views / 200 impressions");
    assert.equal(by.search_to_view.median, null, "no peer has impressions: nothing to compare with");
    assert.equal(by.view_to_enquiry.you, 0, "a real zero is shown as 0, not hidden");

    // the same comparison reaches the weekly email and the PDF
    const destName = (await db.destination.findUniqueOrThrow({ where: { id: me.destinationId } })).name;
    const mail = (await summaryText({ id: me.id, categoryId: me.categoryId, destinationId: me.destinationId, name: "Me" })).text;
    assert.ok(mail.includes(`Profile view to WhatsApp click: 15% against 6.0% for similar listings in ${destName} (above; based on 5 listings; +9.0 points vs the median)`), mail);
    const doc = (await analyticsPdf({ ...me, destination: { name: "X" } }, "7d")).toString("latin1");
    assert.ok(doc.includes("median 6.0%") && doc.includes("above, ahead of 100%") && doc.includes(destName));

    // too few peers in my destination: the same rate is compared across the whole category instead, and says so
    const dest2 = (await db.destination.findFirst({ where: { id: { not: me.destinationId } } })) ?? (await db.destination.create({ data: { slug: `bench-${TAG}`, name: "Bench dest", overview: "x", lat: 0, lng: 0 } }));
    const moved = ids.slice(1, 4); // 3 of the 5 real peers
    await db.business.updateMany({ where: { id: { in: moved } }, data: { destinationId: dest2.id } });
    const wide = (await benchmarks(me, r)).find((x) => x.key === "view_to_whatsapp")!;
    assert.deepEqual([wide.scope, wide.where, wide.median, wide.verdict], ["category", "all destinations", 0.06, "above"]);
    // 5 peers in the other destination, nobody in mine: still compared, from the viewpoint of a listing there
    await db.business.updateMany({ where: { id: { in: ids.slice(1, 6) } }, data: { destinationId: dest2.id } });
    const there = (await benchmarks({ id: me.id, categoryId: me.categoryId, destinationId: dest2.id }, r)).find((x) => x.key === "view_to_whatsapp")!;
    assert.deepEqual([there.scope, there.median], ["destination", 0.06]);
    await db.business.updateMany({ where: { id: { in: ids.slice(1, 6) } }, data: { destinationId: me.destinationId } });

    // thresholds are admin settings: stricter ones hide the comparison, and bad stored values fall back to the defaults
    const stored = await db.setting.findMany({ where: { key: { startsWith: "benchmark." } } });
    try {
      await db.setting.deleteMany({ where: { key: { startsWith: "benchmark." } } });
      assert.deepEqual(await benchmarkConfig(), DEFAULTS);
      const put = (k: string, value: string) => db.setting.upsert({ where: { key: `benchmark.${k}` }, update: { value }, create: { key: `benchmark.${k}`, value } });
      await Promise.all([put("minPeers", "3"), put("minBase", "10"), put("bandPct", "20")]);
      assert.deepEqual(await benchmarkConfig(), { minPeers: 3, minBase: 10, band: 0.2 });
      await Promise.all([put("minPeers", "2"), put("minBase", "0"), put("bandPct", "99")]);
      assert.deepEqual(await benchmarkConfig(), DEFAULTS, `below the floor of ${FLOOR_PEERS} peers, or out of range: ignored`);
    } finally {
      await db.setting.deleteMany({ where: { key: { startsWith: "benchmark." } } });
      if (stored.length) await db.setting.createMany({ data: stored.map(({ key, value }) => ({ key, value })) });
    }
    assert.equal((await benchmarks(me, r, undefined, { ...DEFAULTS, minPeers: 6 })).find((x) => x.key === "view_to_whatsapp")!.median, null, "5 peers are not enough when 6 are required");
    assert.equal((await benchmarks(me, r, undefined, { ...DEFAULTS, minPeers: 3 })).find((x) => x.key === "view_to_whatsapp")!.peers, 5);

    // drop below the peer minimum: the comparison disappears rather than exposing a few listings
    await db.business.update({ where: { id: ids[5] }, data: { status: "pending" } });
    assert.equal((await benchmarks(me, r)).find((x) => x.key === "view_to_whatsapp")!.median, null);
    // a listing with too little traffic gets no rate of its own
    assert.equal((await benchmarks({ id: ids[8], categoryId: cat.id, destinationId: me.destinationId }, r)).find((x) => x.key === "view_to_whatsapp")!.you, null);
    console.log("benchmarks-check: all passed");
  } finally {
    await db.event.deleteMany({ where: { businessId: { in: ids } } });
    await db.business.deleteMany({ where: { id: { in: ids } } });
    await db.destination.deleteMany({ where: { slug: `bench-${TAG}` } });
    await db.category.deleteMany({ where: { id: { in: [cat.id, other.id] } } });
  }
}
main().finally(() => db.$disconnect());
