// Self-check for travel alerts (DEST-10). Run: npx tsx --env-file=.env scripts/alerts-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { liveAlerts, sourceOk } from "../lib/alerts";

async function main() {
  assert.ok(sourceOk("https://sdrf.uk.gov.in/x") && sourceOk("http://a.in"));
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "/relative", "ftp://x", ""]) assert.equal(sourceOk(bad), false, bad);

  const [d1, d2] = await db.destination.findMany({ take: 2 }), now = Date.now(), H = 3600_000, ids: number[] = [];
  const mk = async (destinationId: number | null, from: number, to: number) =>
    ids.push((await db.travelAlert.create({ data: { kind: "road", title: "check", sourceUrl: "https://a.in", destinationId, startsAt: new Date(now + from), endsAt: new Date(now + to), createdById: 0 } })).id) && ids.at(-1)!;
  try {
    const live = await mk(d1.id, -H, H), other = await mk(d2.id, -H, H), all = await mk(null, -H, H), later = await mk(d1.id, H, 2 * H), past = await mk(d1.id, -2 * H, -H);
    const got = (await liveAlerts(d1.id)).map((a) => a.id);
    assert.ok(got.includes(live) && got.includes(all), "own and site-wide");
    assert.ok(!got.includes(other) && !got.includes(later) && !got.includes(past), "other destination, not started, ended");
    const home = (await liveAlerts(null)).map((a) => a.id);
    assert.ok(home.includes(all) && !home.includes(live), "home shows site-wide only");
    assert.ok((await liveAlerts(d1.id, new Date(now + 1.5 * H))).some((a) => a.id === later), "shows once started");
  } finally {
    await db.travelAlert.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
  console.log("alerts-check: all passed");
}
main();
