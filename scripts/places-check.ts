// Self-check for the destination hierarchy (DEST-11). Run: npx tsx --env-file=.env scripts/places-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { liveAlerts } from "../lib/alerts";
import { setLocality, slugify } from "../lib/places";

async function main() {
  assert.equal(slugify("  Gauri Kund (Lower) "), "gauri-kund-lower");
  const [d1, d2, d3] = await db.destination.findMany({ take: 3, orderBy: { id: "asc" } });
  const b = (await db.business.findFirst({ where: { destinationId: d1.id } }))!, before = { localityId: b.localityId, r: [d1, d2, d3].map((d) => d.regionId) };
  const stamp = Date.now(), alerts: number[] = [];
  const region = await db.region.create({ data: { slug: `chk-${stamp}`, name: "Check region" } }), other = await db.region.create({ data: { slug: `chk2-${stamp}`, name: "Other" } });
  const own = await db.locality.create({ data: { destinationId: d1.id, slug: `chk-${stamp}`, name: "Check locality" } });
  const foreign = await db.locality.create({ data: { destinationId: d2.id, slug: `chk-${stamp}`, name: "Elsewhere" } });
  try {
    // a locality from another destination is refused; own one and clearing work
    assert.equal(await setLocality(b.id, foreign.id), false);
    assert.equal(await setLocality(b.id, 999999), false);
    assert.equal(await setLocality(b.id, own.id), true);
    assert.equal((await db.business.findUniqueOrThrow({ where: { id: b.id } })).localityId, own.id);
    // removing the locality untags the listing, it doesn't delete it
    await db.locality.delete({ where: { id: own.id } });
    assert.equal((await db.business.findUniqueOrThrow({ where: { id: b.id } })).localityId, null);

    // region alerts: d1 in region, d2 in another region, d3 in none
    await db.destination.update({ where: { id: d1.id }, data: { regionId: region.id } });
    await db.destination.update({ where: { id: d2.id }, data: { regionId: other.id } });
    await db.destination.update({ where: { id: d3.id }, data: { regionId: null } });
    const now = Date.now(), mk = async (data: { regionId?: number; destinationId?: number }) => (alerts.push((await db.travelAlert.create({ data: { kind: "road", title: "chk", sourceUrl: "https://a.in", startsAt: new Date(now - 6e4), endsAt: new Date(now + 6e4), createdById: 0, ...data } })).id), alerts.at(-1)!);
    const reg = await mk({ regionId: region.id }), site = await mk({}), dest3 = await mk({ destinationId: d3.id });
    const ids = async (id: number | null) => (await liveAlerts(id)).map((a) => a.id);
    assert.ok((await ids(d1.id)).includes(reg) && (await ids(d1.id)).includes(site), "own region + site-wide");
    assert.ok(!(await ids(d2.id)).includes(reg), "other region");
    assert.ok(!(await ids(d3.id)).includes(reg) && (await ids(d3.id)).includes(dest3), "no region: not the region alert");
    assert.ok(!(await ids(null)).includes(reg) && (await ids(null)).includes(site), "home: site-wide only");
  } finally {
    await db.travelAlert.deleteMany({ where: { id: { in: alerts } } });
    await db.business.update({ where: { id: b.id }, data: { localityId: before.localityId } });
    for (const [i, d] of [d1, d2, d3].entries()) await db.destination.update({ where: { id: d.id }, data: { regionId: before.r[i] } });
    await db.locality.deleteMany({ where: { slug: `chk-${stamp}` } });
    await db.region.deleteMany({ where: { id: { in: [region.id, other.id] } } });
    await db.$disconnect();
  }
  console.log("places-check: all passed");
}
main();
