// SRCH: travel dates. What a listing reads as over a trip, and which dates the search accepts. No database queries:
// npx tsx scripts/trip-check.ts
import assert from "node:assert/strict";
import { TRIP_SCORE, tripStatus } from "../lib/closure";
import { parseFilters, searchHref } from "../lib/search";

const days = ["2030-04-29", "2030-04-30", "2030-05-01", "2030-05-02"]; // Mon to Thu
const b = { closedMonths: "", tempClosed: false, hours: JSON.stringify({ mon: "24h", tue: "24h", wed: "24h", thu: "24h" }) };
const shut = (...d: string[]) => ({ days: d.map((day) => ({ day })) });

assert.equal(tripStatus(b, days), "open");
assert.equal(tripStatus({ ...b, tempClosed: true }, days), "closed");
assert.equal(tripStatus({ ...b, closedMonths: "4,5" }, days), "closed");
assert.equal(tripStatus({ ...b, closedMonths: "5" }, days), "part", "the trip runs into a closed month");
assert.equal(tripStatus({ ...b, closedMonths: "5" }, days.slice(0, 2)), "open", "it ends before the closed month starts");
assert.equal(tripStatus({ ...b, closedMonths: "1,12" }, days), "open", "month 1 isn't month 12 or vice versa");
assert.equal(tripStatus({ ...b, units: [shut("2030-04-29", "2030-04-30"), shut()] }, days), "open", "one room type is free throughout");
assert.equal(tripStatus({ ...b, units: [shut("2030-04-29"), shut("2030-05-02")] }, days), "part", "no one type covers the trip");
assert.equal(tripStatus({ ...b, units: [shut(...days)] }, days), "closed");
assert.equal(tripStatus({ ...b, hours: "" }, days), "unknown");
assert.equal(tripStatus({ ...b, hours: "{}" }, days), "unknown");
assert.equal(tripStatus({ ...b, hours: JSON.stringify({ mon: "24h" }) }, ["2030-05-01"]), "closed", "shut on Wednesdays");
assert.equal(tripStatus({ ...b, hours: JSON.stringify({ mon: "24h" }) }, days), "open", "open on one of the days");
assert.ok(TRIP_SCORE.closed < TRIP_SCORE.part && TRIP_SCORE.part < TRIP_SCORE.unknown && TRIP_SCORE.unknown < TRIP_SCORE.open);

const dates = (from?: string, to?: string) => { const f = parseFilters({ from, to }); return [f.from, f.to]; };
assert.deepEqual(dates("2030-05-01", "2030-05-04"), ["2030-05-01", "2030-05-04"]);
assert.deepEqual(dates("2030-05-01"), ["2030-05-01", ""]);
assert.deepEqual(dates("2030-05-01", "2030-05-01"), ["2030-05-01", ""], "same day is one day");
assert.deepEqual(dates("2030-05-04", "2030-05-01"), ["2030-05-04", ""], "leaving before arriving is one day");
for (const [from, to] of [["2020-01-01", "2030-01-01"], ["2030-02-31", ""], ["soon", ""], ["", "2030-05-01"], ["2030-05-01", "2032-05-01"]])
  assert.deepEqual(dates(from, to), ["", ""], `${from} to ${to} is dropped`);
assert.equal(searchHref(parseFilters({ from: "2030-05-01", to: "2030-05-04" })), "/search?from=2030-05-01&to=2030-05-04");
console.log("trip-check: all passed");
