// SRCH-03/07/08/10/14: filters, sorts, URL round trip and did-you-mean, against the seeded data.
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { didYouMean, distance, kmFor, parseFilters, searchBusinesses, searchHref } from "../lib/search";
import { bayesRating, rankingConfig } from "../lib/ranking";
import { hoursFromForm, isOpenNow, openLabel } from "../lib/hours";
import { skeleton, soundsLike } from "../lib/translit";

(async () => {
  const run = (o: Record<string, string | string[]>) => searchBusinesses(parseFilters(o), {});
  const all = await run({});
  assert.ok(all.length >= 3, "seeded listings");
  const cfg = await rankingConfig(), rated = await run({ sort: "rating" }), bs = rated.map((b) => bayesRating(b, cfg));
  assert.deepEqual(bs, [...bs].sort((a, b) => b - a), "Top rated sort uses the Bayesian review score");
  const priced = (await run({ sort: "price_asc" })).filter((b) => b.priceFrom != null).map((b) => b.priceFrom!);
  assert.deepEqual(priced, [...priced].sort((a, b) => a - b), "price low to high");
  const cheap = await run({ max: "1000" });
  assert.ok(cheap.every((b) => b.priceFrom != null && b.priceFrom <= 1000), "price cap");
  const cat = (await db.category.findFirst({ where: { businesses: { some: { status: "approved" } } } }))!;
  assert.ok((await run({ cat: cat.slug })).every((b) => b.categoryId === cat.id), "category filter");
  assert.equal((await run({ q: "zzzz" })).length, 0, "no match");
  assert.equal((await run({ am: ["Not a facility"] })).length, all.length, "unknown facility ignored");
  // the URL carries the state and drops defaults
  const f = parseFilters({ q: "chopta", sort: "rating", verified: "1", am: ["Wi-Fi", "Parking"], rating: "9" });
  assert.equal(f.rating, 0, "rating only 3 or 4");
  assert.equal(searchHref(f), "/search?q=chopta&sort=rating&verified=1&am=Wi-Fi&am=Parking");
  assert.equal(searchHref(f, { verified: "", am: [] }), "/search?q=chopta&sort=rating");
  assert.equal(distance("kedarnth", "kedarnath"), 1);
  assert.equal(didYouMean("kedarnth stay", ["Kedarnath", "Stay"]), "kedarnath stay");
  assert.equal(didYouMean("chopta", ["Chopta"]), null, "nothing to fix");
  // SRCH-03: sound-alike matching across scripts and spellings
  assert.equal(skeleton("केदारनाथ"), skeleton("Kedarnath"));
  assert.equal(skeleton("Kedarnaath"), skeleton("Kedarnath"));
  assert.equal(skeleton("तुंगनाथ"), skeleton("Tungnath"));
  assert.ok(soundsLike("choptaa", "Chopta Hotels"), "variant spelling");
  assert.ok(!soundsLike("kedarnath", "Tungnath Trek Co"), "different place");
  assert.ok((await run({ q: "केदारनाथ" })).length > 0 || (await run({ q: "kedarnath" })).length === 0, "Devanagari finds Kedarnath");
  assert.ok((await run({ q: "kedarnaath" })).length === (await run({ q: "kedarnath" })).length, "variant spelling finds the same listings");
  // PROF-07: hours, in India time. 2026-01-05 is a Monday; 04:00 UTC = 09:30 IST.
  const form = (m: Record<string, string>) => (k: string) => m[k] ?? "";
  const h = JSON.parse(hoursFromForm(form({ h_mon_on: "1", h_mon_open: "09:00", h_mon_close: "18:00", h_tue_on: "1", h_tue_all: "1" }))!);
  assert.deepEqual(h, { mon: "09:00-18:00", tue: "24h" });
  assert.equal(hoursFromForm(form({ h_mon_on: "1", h_mon_open: "18:00", h_mon_close: "09:00" })), null, "close before open");
  assert.equal(isOpenNow(h, new Date("2026-01-05T04:00:00Z")), true, "Monday 09:30 IST");
  assert.equal(isOpenNow(h, new Date("2026-01-05T13:00:00Z")), false, "Monday 18:30 IST");
  assert.equal(isOpenNow(h, new Date("2026-01-07T04:00:00Z")), false, "Wednesday is closed");
  assert.equal(isOpenNow(null), null);
  assert.equal(openLabel(h, new Date("2026-01-05T13:00:00Z"))?.text, "Closed now · opens Tuesday");
  // SRCH-11/12: location and map area come from the URL, rounded, and bad values are dropped
  const n = parseFilters({ near: "30.4833,79.0833", radius: "25", sort: "distance", bbox: "30.1,79.0,30.9,79.9" });
  assert.equal(n.near, "30.48,79.08");
  assert.equal(parseFilters({ near: "abc" }).near, "", "not coordinates");
  assert.equal(parseFilters({ near: "95,10" }).near, "", "off the globe");
  assert.equal(parseFilters({ bbox: "31,79,30,80" }).bbox, "", "south above north");
  assert.equal(parseFilters({ radius: "7" }).radius, 0, "only the offered radii");
  const near = await searchBusinesses(n, {});
  const kms = near.map((b) => kmFor(b, n)!);
  assert.deepEqual(kms, [...kms].sort((a, b) => a - b), "nearest first");
  assert.ok(kms.every((k) => k <= 25), "inside the radius");
  assert.equal(searchHref(n), "/search?sort=distance&near=30.48%2C79.08&radius=25&bbox=30.1%2C79%2C30.9%2C79.9");
  console.log("search-check ok");
})();
