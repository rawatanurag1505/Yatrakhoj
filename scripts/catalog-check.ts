// BIZ-03/05, DEST-08: switched-off categories, draft destinations and listings that serve several destinations. Run: npx tsx scripts/catalog-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { searchBusinesses, parseFilters } from "../lib/search";
import { saveDetails } from "../lib/details";
import { businessFromForm } from "../lib/business";

(async () => {
  const b = await db.business.findFirstOrThrow({ where: { status: "approved", category: { groupName: "Stay" } }, include: { destination: true } });
  const [a, c] = await db.destination.findMany({ where: { id: { not: b.destinationId } }, take: 2 });
  // saveDetails rewrites price, pin, attrs and hours from the (empty) form, so keep a copy and put it back at the end
  const { priceFrom, priceTo, lat, lng, attrs, hours, nameHi, descriptionHi } = b, get = () => "";
  const save = (also: number[]) => saveDetails(b.id, get, (k) => (k === "also" ? also.map(String) : []));

  // listed under another destination it serves, and only up to 4
  assert.ok((await save([a.id])).ok);
  const under = async (slug: string) => (await searchBusinesses(parseFilters({ dest: slug }), {})).some((x) => x.id === b.id);
  assert.equal(await under(a.slug), true, "shows under an also-served destination");
  assert.equal(await under(c.slug), false);
  assert.equal(await under(b.destination.slug), true, "still under its own");

  // its own destination is ignored; a draft destination can't be added and hides its listings from search
  await save([b.destinationId]);
  assert.equal((await db.business.findUniqueOrThrow({ where: { id: b.id }, include: { alsoIn: true } })).alsoIn.length, 0);
  await db.destination.update({ where: { id: a.id }, data: { published: false } });
  await save([a.id]);
  assert.equal((await db.business.findUniqueOrThrow({ where: { id: b.id }, include: { alsoIn: true } })).alsoIn.length, 0, "draft destination refused");
  await db.destination.update({ where: { id: b.destinationId }, data: { published: false } });
  assert.equal(await under(b.destination.slug), false, "draft destination's listings stay out of search");
  await db.destination.update({ where: { id: b.destinationId }, data: { published: true } });

  // a switched-off category can't take new listings
  const cat = await db.category.findFirstOrThrow({ where: { id: b.categoryId } });
  await db.category.update({ where: { id: cat.id }, data: { active: false } });
  const fd = new FormData();
  for (const [k, v] of Object.entries({ name: "X", whatsapp: "9876543210", description: "A test description long enough to pass the fifty character rule.", address: "y", destination: b.destinationId, category: cat.id })) fd.set(k, String(v));
  assert.equal(typeof (await businessFromForm(fd)), "string", "off category refused");
  await db.category.update({ where: { id: cat.id }, data: { active: true } });
  assert.equal(typeof (await businessFromForm(fd)), "object", "same form passes once it is on again");

  await db.destination.update({ where: { id: a.id }, data: { published: true } });
  await db.business.update({ where: { id: b.id }, data: { alsoIn: { set: [] }, priceFrom, priceTo, lat, lng, attrs, hours, nameHi, descriptionHi } });
  console.log("catalog-check ok");
})();
