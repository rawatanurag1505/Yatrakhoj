// RANK-01..09: pure self-check for the listing ranking model. No database queries, so it runs anywhere:
// npx tsx scripts/ranking-check.ts
import assert from "node:assert/strict";
import * as enquiry from "../lib/enquiry";
import { matchesFilters, parseFilters, SORTS } from "../lib/search";
import {
  aggregateEngagement, availabilityScore, bayesRating, compareRecommended, DEFAULT_CONFIG, destinationScore, engagementScore,
  FACTORS, freshnessScore, newListingBoost, organicOnly, parseConfig, qualityScore, rankingConfig, relevanceScore, reviewScore,
  scoreAll, scoreListing, SETTING_KEYS, sortRanked, type Rankable, type Ranked, type RankingConfig, type Score, type Weights,
} from "../lib/ranking";

const DAY = 86400_000;
const NOW = new Date("2026-12-21T04:00:00Z"); // Monday 09:30 IST, December
const OPEN_24 = JSON.stringify({ mon: "24h", tue: "24h", wed: "24h", thu: "24h", fri: "24h", sat: "24h", sun: "24h" });
const DESC = "A comfortable mountain homestay with clean rooms, hot water, home-cooked meals, free parking and beautiful valley views for every traveller.";
const DEST = { id: 1, slug: "chopta", name: "Chopta", nameHi: null, lat: 30.4833, lng: 79.0833 };
const oldDate = new Date(NOW.getTime() - 400 * DAY);

const base = (o: Partial<Rankable> = {}): Rankable => ({
  id: 1, name: "Himalaya Homestay", nameHi: null, description: DESC, descriptionHi: null, faqs: "Q | A",
  attrs: JSON.stringify({ amenities: ["Wi-Fi"] }), address: "Sari village", website: "https://example.com",
  priceFrom: 1200, lat: DEST.lat, lng: DEST.lng, hours: OPEN_24, infoUpdatedAt: NOW, rating: 4.5, reviewCount: 10,
  tempClosed: false, closedMonths: "", approvedAt: oldDate, createdAt: oldDate,
  destination: DEST, alsoIn: [], category: { name: "Homestay", nameHi: null }, locality: { name: "Sari", nameHi: null }, _count: { photos: 3 },
  ...o,
});
const near = (a: number, b: number, eps = 1e-6, msg?: string) => assert.ok(Math.abs(a - b) <= eps, msg ?? `${a} should be within ${eps} of ${b}`);
const within = (v: number) => assert.ok(v >= 0 && v <= 100, `${v} is outside 0-100`);

async function main() {
  // --- config validation and fallback -------------------------------------------------------
  assert.equal(SETTING_KEYS.length, 5);
  assert.deepEqual(parseConfig({}), DEFAULT_CONFIG, "empty settings use defaults");
  assert.deepEqual(parseConfig({ "ranking.weights": "{not json", "ranking.bayes": "null", "ranking.freshness": "[]" }), DEFAULT_CONFIG, "bad JSON falls back to defaults");
  const custom = parseConfig({
    "ranking.weights": JSON.stringify({ relevance: 40, destination: 20, quality: 10, reviews: 15, engagement: 10, availability: 5 }),
    "ranking.bayes": JSON.stringify({ priorCount: 0, priorMean: 1 }),
    "ranking.engagement": JSON.stringify({ windowDays: 30, scale: 10 }),
    "ranking.newListing": JSON.stringify({ days: 0, maxBoost: 0 }),
    "ranking.freshness": JSON.stringify({ fullDays: 10, staleDays: 20, floor: 0 }),
  });
  assert.equal(custom.weights.relevance, 40);
  assert.equal(custom.bayes.priorCount, 0);
  assert.equal(custom.bayes.priorMean, 1);
  assert.equal(custom.engagement.windowDays, 30);
  assert.equal(custom.engagement.scale, 10);
  assert.equal(custom.newListing.days, 0, "0 days switches the new-listing boost off");
  assert.equal(custom.newListing.maxBoost, 0);
  assert.deepEqual(custom.freshness, { fullDays: 10, staleDays: 20, floor: 0 });
  const bad = parseConfig({
    "ranking.weights": JSON.stringify({ relevance: 200, destination: -5, quality: 10, reviews: 15, engagement: 10, availability: 5, extra: 99 }),
    "ranking.bayes": JSON.stringify({ priorCount: 5.5, priorMean: 6 }),
    "ranking.engagement": JSON.stringify({ windowDays: 0, scale: 0 }),
    "ranking.newListing": JSON.stringify({ days: -1, maxBoost: 101 }),
    "ranking.freshness": JSON.stringify({ fullDays: 200, staleDays: 100, floor: 150 }),
  });
  assert.equal(bad.weights.relevance, DEFAULT_CONFIG.weights.relevance, "out-of-range weight falls back");
  assert.equal(bad.weights.destination, DEFAULT_CONFIG.weights.destination);
  assert.equal(bad.weights.quality, 10, "valid fields are kept");
  assert.equal(bad.bayes.priorCount, DEFAULT_CONFIG.bayes.priorCount);
  assert.equal(bad.bayes.priorMean, DEFAULT_CONFIG.bayes.priorMean);
  assert.equal(bad.engagement.windowDays, DEFAULT_CONFIG.engagement.windowDays);
  assert.equal(bad.engagement.scale, DEFAULT_CONFIG.engagement.scale);
  assert.equal(bad.newListing.days, DEFAULT_CONFIG.newListing.days);
  assert.equal(bad.newListing.maxBoost, DEFAULT_CONFIG.newListing.maxBoost);
  assert.deepEqual(bad.freshness, DEFAULT_CONFIG.freshness, "stale days must exceed full days; both fall back");

  // --- factor bounds and weighted total -----------------------------------------------------
  const b = base();
  const s = scoreListing(b, { query: "homestay" }, { cfg: DEFAULT_CONFIG, now: NOW });
  for (const k of FACTORS) within(s.factors[k]);
  within(s.total);
  const expected = FACTORS.reduce((sum, k) => sum + s.factors[k] * DEFAULT_CONFIG.weights[k], 0) / 100;
  near(s.total, expected);
  assert.equal(s.boost, 0, "no boost unless explicitly applied");

  const onlyRelevance: RankingConfig = { ...DEFAULT_CONFIG, weights: { relevance: 100, destination: 0, quality: 0, reviews: 0, engagement: 0, availability: 0 } };
  near(scoreListing(b, { query: "himalaya" }, { cfg: onlyRelevance, now: NOW }).total, 100, 1e-9);
  const doubled: RankingConfig = { ...DEFAULT_CONFIG, weights: Object.fromEntries(FACTORS.map((k) => [k, DEFAULT_CONFIG.weights[k] * 2])) as Weights };
  near(scoreListing(b, { query: "homestay" }, { cfg: doubled, now: NOW }).total, s.total);
  const zeroWeights: RankingConfig = { ...DEFAULT_CONFIG, weights: { relevance: 0, destination: 0, quality: 0, reviews: 0, engagement: 0, availability: 0 } };
  near(scoreListing(b, { query: "homestay" }, { cfg: zeroWeights, now: NOW }).total, s.total, 1e-9);
  assert.equal(typeof rankingConfig, "function");

  // --- relevance: field weights, phrase, sound-alike, multi-word average --------------------
  assert.equal(relevanceScore(b, ""), 100, "no query is neutral");
  assert.equal(relevanceScore(b, "   "), 100);
  assert.equal(relevanceScore(b, "himalaya"), 100, "name match");
  assert.equal(relevanceScore(b, "himalaya homestay"), 100, "full phrase in name");
  const plain = { name: "Mountain Nest", category: { name: "Stay", nameHi: null }, locality: { name: "Sari", nameHi: null }, description: "We serve tea and meals.", attrs: "{}", faqs: "", address: "Sari village" };
  assert.equal(relevanceScore(base({ ...plain, category: { name: "Taxi Service", nameHi: null } }), "taxi"), 70, "category match");
  assert.equal(relevanceScore(base({ ...plain, destination: { ...DEST, id: 2, slug: "kedarnath", name: "Kedarnath" } }), "kedarnath"), 60, "destination match");
  assert.equal(relevanceScore(base(plain), "sari"), 70, "locality beats address");
  assert.equal(relevanceScore(base({ ...plain, attrs: JSON.stringify({ amenities: ["Wi-Fi"] }) }), "wi-fi"), 50, "services/attributes match");
  assert.equal(relevanceScore(base({ ...plain, description: "We arrange river rafting trips and camping for groups, with safety gear, guides and transport from the village." }), "rafting"), 40, "description match");
  assert.equal(relevanceScore(base({ ...plain, description: "We serve tea and meals." }), "choptaa"), 48, "sound-alike is worth 0.8 of an exact destination match");
  assert.equal(relevanceScore(base({ description: "We serve tea and mountain views." }), "homestay mountain"), 70, "average best match per query word");
  for (const q of ["", "xyz", "taxi chopta", "केदारनाथ"]) within(relevanceScore(b, q));

  // --- destination: primary, service area, distance penalty, near ---------------------------
  assert.equal(destinationScore(b), 100, "no destination context is neutral");
  assert.equal(destinationScore(b, { destination: { id: 1, slug: "chopta", lat: DEST.lat, lng: DEST.lng } }), 100);
  assert.equal(destinationScore(b, { destination: { slug: "chopta" } }), 100, "slug match without coordinates");
  assert.equal(destinationScore(base({ destination: { ...DEST, id: 2, slug: "other", name: "Other", lat: 31, lng: 80 }, alsoIn: [{ id: 1, slug: "chopta" }] }), { destination: { id: 1, slug: "chopta", lat: DEST.lat, lng: DEST.lng } }), 75, "service area");
  near(destinationScore(base({ lat: DEST.lat + 1, destination: { ...DEST, id: 2, slug: "other", name: "Other", lat: 31, lng: 80 }, alsoIn: [{ id: 1, slug: "chopta" }] }), { destination: { id: 1, slug: "chopta", lat: DEST.lat, lng: DEST.lng } }), 55);
  near(destinationScore(base({ lat: DEST.lat + 1 }), { destination: { id: 1, slug: "chopta", lat: DEST.lat, lng: DEST.lng } }), 80, 1e-6, "distance penalty caps at 20");
  assert.equal(destinationScore(base({ destination: { ...DEST, id: 2, slug: "other", name: "Other" }, alsoIn: [] }), { destination: { id: 1, slug: "chopta" } }), 0, "unrelated destination");
  assert.equal(destinationScore(b, { near: { lat: DEST.lat, lng: DEST.lng }, radius: 50 }), 100, "visitor at the listing");
  assert.equal(destinationScore(base({ lat: DEST.lat + 1 }), { near: { lat: DEST.lat, lng: DEST.lng }, radius: 50 }), 0, "outside the distance scale");
  within(destinationScore(base({ lat: DEST.lat + 0.1 }), { near: { lat: DEST.lat, lng: DEST.lng }, radius: 50 }));

  // --- quality: completeness + freshness -----------------------------------------------------
  assert.equal(freshnessScore(NOW, DEFAULT_CONFIG, NOW), 100);
  assert.equal(freshnessScore(new Date(NOW.getTime() - 90 * DAY), DEFAULT_CONFIG, NOW), 100, "<= 90 days is full credit");
  assert.equal(freshnessScore(new Date(NOW.getTime() - 365 * DAY), DEFAULT_CONFIG, NOW), 40, "365 days sits at the floor");
  near(freshnessScore(new Date(NOW.getTime() - 200 * DAY), DEFAULT_CONFIG, NOW), 76);
  assert.equal(freshnessScore(null, DEFAULT_CONFIG, NOW), 40, "unknown freshness gets the floor");
  assert.equal(freshnessScore(new Date(NOW.getTime() - 365 * DAY), { ...DEFAULT_CONFIG, freshness: { fullDays: 90, staleDays: 365, floor: 60 } }, NOW), 60);
  assert.equal(qualityScore(base(), DEFAULT_CONFIG, NOW), 100, "complete, fresh listing");
  const bare = base({ description: "", priceFrom: null, lat: null, hours: "", attrs: "{}", faqs: "", website: null, _count: { photos: 0 }, infoUpdatedAt: new Date(NOW.getTime() - 365 * DAY) });
  near(qualityScore(bare, DEFAULT_CONFIG, NOW), 8, 1e-9, "empty profile (0) + stale freshness (40) * 0.2");

  // --- reviews: Bayesian confidence adjustment ----------------------------------------------
  assert.equal(bayesRating({ rating: 5, reviewCount: 0 }, DEFAULT_CONFIG), 4, "no reviews starts at the prior mean");
  assert.equal(reviewScore({ rating: 5, reviewCount: 0 }, DEFAULT_CONFIG), 75);
  near(bayesRating({ rating: 5, reviewCount: 1 }, DEFAULT_CONFIG), 25 / 6);
  near(bayesRating({ rating: 4.8, reviewCount: 100 }, DEFAULT_CONFIG), 500 / 105);
  assert.ok(reviewScore({ rating: 4.8, reviewCount: 100 }, DEFAULT_CONFIG) > reviewScore({ rating: 5, reviewCount: 1 }, DEFAULT_CONFIG), "many consistent reviews beat one 5-star review");
  const noPrior: RankingConfig = { ...DEFAULT_CONFIG, bayes: { priorCount: 0, priorMean: 3 } };
  assert.equal(bayesRating({ rating: 5, reviewCount: 1 }, noPrior), 5, "zero prior uses the raw rating");
  assert.equal(bayesRating({ rating: 5, reviewCount: 0 }, noPrior), 3);
  assert.equal(reviewScore({ rating: 5, reviewCount: 0 }, { ...DEFAULT_CONFIG, bayes: { priorCount: 5, priorMean: 3 } }), 50);

  // --- engagement: saturation and dedupe ----------------------------------------------------
  assert.equal(engagementScore({ saves: 0, whatsapp: 0, calls: 0 }, DEFAULT_CONFIG), 0);
  near(engagementScore({ saves: 25, whatsapp: 0, calls: 0 }, DEFAULT_CONFIG), 100 * (1 - Math.exp(-1)));
  const e10 = engagementScore({ saves: 5, whatsapp: 3, calls: 2 }, DEFAULT_CONFIG);
  const e25 = engagementScore({ saves: 10, whatsapp: 10, calls: 5 }, DEFAULT_CONFIG);
  const e100 = engagementScore({ saves: 40, whatsapp: 30, calls: 30 }, DEFAULT_CONFIG);
  assert.ok(e10 < e25 && e25 < e100 && e100 <= 100, "saturation is monotonic and capped at 100");
  assert.ok(engagementScore({ saves: 25, whatsapp: 0, calls: 0 }, { ...DEFAULT_CONFIG, engagement: { windowDays: 90, scale: 10 } }) > e25, "smaller K saturates faster");
  within(engagementScore({ saves: -5, whatsapp: 0, calls: 0 }, DEFAULT_CONFIG));
  const agg = aggregateEngagement(
    [{ refId: 1, userId: 10 }, { refId: 1, userId: 10 }, { refId: 1, userId: 11 }, { refId: 2, userId: 10 }],
    [
      { businessId: 1, type: "whatsapp_click", userId: 10, sessionId: "a" },
      { businessId: 1, type: "whatsapp_click", userId: 10, sessionId: "b" },
      { businessId: 1, type: "whatsapp_click", userId: null, sessionId: "s1" },
      { businessId: 1, type: "whatsapp_click", userId: null, sessionId: "s1" },
      { businessId: 1, type: "whatsapp_click", userId: null, sessionId: "s2" },
      { businessId: 1, type: "call_click", userId: null, sessionId: "s1" },
      { businessId: 1, type: "call_click", userId: 10, sessionId: "a" },
      { businessId: null, type: "call_click", userId: null, sessionId: "x" },
      { businessId: 1, type: "directions_click", userId: null, sessionId: "s3" },
    ],
  );
  assert.deepEqual(agg.get(1), { saves: 2, whatsapp: 3, calls: 2 }, "unique saves and unique clicks per visitor; other click types ignored");
  assert.deepEqual(agg.get(2), { saves: 1, whatsapp: 0, calls: 0 });
  const aggNoSaves = aggregateEngagement([], []);
  assert.equal(aggNoSaves.size, 0);

  // --- availability -------------------------------------------------------------------------
  assert.equal(availabilityScore({ hours: OPEN_24, tempClosed: false, closedMonths: "" }, NOW), 100);
  assert.equal(availabilityScore({ hours: "", tempClosed: false, closedMonths: "" }, NOW), 70, "unknown hours");
  assert.equal(availabilityScore({ hours: JSON.stringify({ mon: "10:00-18:00" }), tempClosed: false, closedMonths: "" }, NOW), 40, "closed at 09:30 IST");
  assert.equal(availabilityScore({ hours: OPEN_24, tempClosed: true, closedMonths: "" }, NOW), 0, "temporarily closed");
  assert.equal(availabilityScore({ hours: OPEN_24, tempClosed: false, closedMonths: "12" }, NOW), 0, "closed for December");
  assert.equal(availabilityScore({ hours: OPEN_24, tempClosed: false, closedMonths: "1,2" }, NOW), 100);

  // --- new-listing exposure: bounded, decaying, Recommended only ----------------------------
  assert.equal(newListingBoost({ approvedAt: NOW }, DEFAULT_CONFIG, NOW), 6);
  near(newListingBoost({ approvedAt: new Date(NOW.getTime() - 15 * DAY) }, DEFAULT_CONFIG, NOW), 3);
  assert.equal(newListingBoost({ approvedAt: new Date(NOW.getTime() - 30 * DAY) }, DEFAULT_CONFIG, NOW), 0, "expires after the window");
  assert.equal(newListingBoost({ approvedAt: new Date(NOW.getTime() - 31 * DAY) }, DEFAULT_CONFIG, NOW), 0);
  near(newListingBoost({ approvedAt: null, createdAt: new Date(NOW.getTime() - 15 * DAY) }, DEFAULT_CONFIG, NOW), 3, 1e-9, "falls back to createdAt");
  assert.equal(newListingBoost({ approvedAt: null, createdAt: null }, DEFAULT_CONFIG, NOW), 0);
  assert.equal(newListingBoost({ approvedAt: NOW }, { ...DEFAULT_CONFIG, newListing: { days: 0, maxBoost: 6 } }, NOW), 0, "window 0 disables it");
  assert.equal(newListingBoost({ approvedAt: NOW }, { ...DEFAULT_CONFIG, newListing: { days: 30, maxBoost: 0 } }, NOW), 0, "boost 0 disables it");

  const newItem = base({ id: 2, approvedAt: NOW, createdAt: NOW });
  const noBoost = scoreAll([newItem], {}, { cfg: DEFAULT_CONFIG, now: NOW, applyNewListingBoost: false })[0];
  const boosted = scoreAll([newItem], {}, { cfg: DEFAULT_CONFIG, now: NOW, applyNewListingBoost: true })[0];
  assert.equal(noBoost.score.boost, 0, "boost is off unless requested");
  assert.equal(boosted.score.boost, 6);
  near(boosted.score.total, noBoost.score.total);
  near(boosted.score.score, Math.min(100, boosted.score.total + 6));
  const capped = scoreAll([newItem], { query: "himalaya" }, { cfg: onlyRelevance, now: NOW, applyNewListingBoost: true })[0];
  assert.equal(capped.score.total, 100);
  assert.equal(capped.score.score, 100, "boost never pushes the score past 100");

  // A better match still outranks a new listing with the boost: 30 relevance points > 6 boost points.
  const strongOld = base({ id: 3, name: "Taxi Stand", approvedAt: oldDate, createdAt: oldDate });
  const weakNew = base({ id: 4, name: "Mountain Nest", description: "We serve tea and meals.", approvedAt: NOW, createdAt: NOW });
  const bounded = scoreAll([weakNew, strongOld], { query: "taxi" }, { cfg: DEFAULT_CONFIG, now: NOW, applyNewListingBoost: true }).sort(compareRecommended);
  assert.equal(bounded[0].item.id, strongOld.id, "bounded boost cannot leapfrog a much better match");
  assert.equal(bounded[1].score.boost, 6);

  // --- paid separation ----------------------------------------------------------------------
  const free = base({ id: 9 });
  const paid = { ...free, plan: "premium" } as Rankable;
  near(scoreListing(paid, { query: "homestay" }, { cfg: DEFAULT_CONFIG, now: NOW }).total, scoreListing(free, { query: "homestay" }, { cfg: DEFAULT_CONFIG, now: NOW }).total);
  assert.equal("score" in enquiry, false, "the old plan-boost score() is gone from organic ranking");
  assert.deepEqual(organicOnly([{ id: 1 }, { id: 2 }, { id: 3 }], [{ id: 2 }]), [{ id: 1 }, { id: 3 }], "sponsored listings are excluded from organic results");
  assert.deepEqual(organicOnly([{ id: 1 }], []), [{ id: 1 }]);

  // --- sort orders and deterministic tie-breakers -------------------------------------------
  assert.deepEqual(SORTS, { relevance: "Recommended", rating: "Top rated", price_asc: "Lowest price", price_desc: "Highest price", newest: "Newest", distance: "Nearest" });
  assert.equal(parseFilters({}).sort, "relevance", "old default URL still works");
  const a = base({ id: 1, name: "Listing 1", rating: 5, reviewCount: 1, priceFrom: 500, createdAt: new Date("2026-01-01T00:00:00Z") });
  const c = base({ id: 2, name: "Listing 2", rating: 4.5, reviewCount: 20, priceFrom: 900, createdAt: new Date("2026-12-01T00:00:00Z") });
  const d = base({ id: 3, name: "Listing 3", rating: 4.5, reviewCount: 20, priceFrom: null, createdAt: undefined });
  const ranked = scoreAll([a, c, d], {}, { cfg: DEFAULT_CONFIG, now: NOW });
  const ids = (xs: Ranked<Rankable>[]) => xs.map((x) => x.item.id);
  assert.deepEqual(ids(sortRanked(ranked, "rating", { cfg: DEFAULT_CONFIG })), [2, 3, 1], "Top rated uses the Bayesian score, then review count, then id");
  assert.deepEqual(ids(sortRanked(ranked, "price_asc", { cfg: DEFAULT_CONFIG })), [1, 2, 3], "Lowest price puts missing prices last");
  assert.deepEqual(ids(sortRanked(ranked, "price_desc", { cfg: DEFAULT_CONFIG })), [2, 1, 3], "Highest price puts missing prices last");
  assert.deepEqual(ids(sortRanked(ranked, "newest", { cfg: DEFAULT_CONFIG })), [2, 1, 3], "Newest puts missing dates last");
  const kms = new Map([[1, 5], [2, 1], [3, 1]]);
  assert.deepEqual(ids(sortRanked(ranked, "distance", { cfg: DEFAULT_CONFIG, km: (x) => kms.get(x.id) ?? Infinity })), [2, 3, 1], "Nearest, ties by Recommended");
  assert.deepEqual(ids(sortRanked(ranked, "relevance", { cfg: DEFAULT_CONFIG })), ids([...ranked].sort(compareRecommended)));

  const sc = (over: Partial<Score> = {}): Score => ({ total: 50, boost: 0, score: 50, factors: { relevance: 50, destination: 50, quality: 50, reviews: 50, engagement: 0, availability: 70 }, ...over });
  const r = (id: number, score: Score, item: Partial<Rankable> = {}): Ranked<Rankable> => ({ item: base({ id, ...item }), score });
  const order = (xs: Ranked<Rankable>[]) => xs.sort(compareRecommended).map((x) => x.item.id);
  assert.deepEqual(order([r(1, sc({ score: 50 })), r(2, sc({ score: 60 }))]), [2, 1], "total score first");
  assert.deepEqual(order([r(1, sc({ factors: { ...sc().factors, relevance: 50 } })), r(2, sc({ factors: { ...sc().factors, relevance: 60 } }))]), [2, 1], "then relevance");
  assert.deepEqual(order([r(1, sc({ factors: { ...sc().factors, reviews: 50 } })), r(2, sc({ factors: { ...sc().factors, reviews: 60 } }))]), [2, 1], "then Bayesian review score");
  assert.deepEqual(order([r(1, sc({}), { reviewCount: 10 }), r(2, sc({}), { reviewCount: 20 })]), [2, 1], "then review count");
  assert.deepEqual(order([r(2, sc({})), r(1, sc({}))]), [1, 2], "then id, ascending");

  // --- filters run before scoring -----------------------------------------------------------
  const f = parseFilters({ max: "1000", am: ["Wi-Fi"], open: "1", near: "30.48,79.08", radius: "25" });
  const good = base({ id: 1, priceFrom: 800 });
  assert.ok(matchesFilters(good, f));
  assert.ok(!matchesFilters(base({ id: 2, priceFrom: 2000 }), f), "price cap");
  assert.ok(!matchesFilters(base({ id: 3, priceFrom: null }), f), "no price can't meet a price cap");
  assert.ok(!matchesFilters(base({ id: 4, priceFrom: 800, attrs: "{}" }), f), "facility");
  assert.ok(!matchesFilters(base({ id: 5, priceFrom: 800, tempClosed: true }), f), "closed");
  assert.ok(!matchesFilters(base({ id: 6, priceFrom: 800, lat: DEST.lat + 1 }), f), "radius");
  assert.ok(!matchesFilters(base({ id: 7, priceFrom: 800, lat: 30.1, lng: 79.0 }), parseFilters({ bbox: "30.4,79.0,30.6,79.2" })), "map bounds");
  const candidates = [good, base({ id: 2, priceFrom: 2000 }), base({ id: 3, priceFrom: 700, tempClosed: true }), base({ id: 4, priceFrom: 900 })];
  const filtered = candidates.filter((x) => matchesFilters(x, f));
  assert.deepEqual(filtered.map((x) => x.id), [1, 4], "only qualifying listings reach the scorer");
  const filteredRanked = scoreAll(filtered, { query: "homestay" }, { cfg: DEFAULT_CONFIG, now: NOW }).sort(compareRecommended);
  assert.deepEqual(new Set(ids(filteredRanked)), new Set([1, 4]), "ranking never adds or removes a listing");

  // Factor values are always finite and bounded for odd inputs.
  const odd = base({ rating: 0, reviewCount: 0, priceFrom: null, lat: null, lng: null, hours: "", attrs: "not json", faqs: "", description: "", infoUpdatedAt: null, tempClosed: true });
  const oddScore = scoreListing(odd, { query: "!!!", destination: { id: 99, slug: "nowhere" } }, { cfg: DEFAULT_CONFIG, now: NOW, engagement: { saves: 0, whatsapp: 0, calls: 0 } });
  for (const k of FACTORS) within(oddScore.factors[k]);
  within(oddScore.total);
}

main().then(() => console.log("ranking-check ok"));
