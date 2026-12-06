// Self-check for listing details (BIZ-04, price range, pin). Run: npx tsx scripts/attributes-check.ts
import assert from "node:assert/strict";
import { attrFields, attrsFromForm, kmBetween, parseAttrs, pinFromForm, priceFromForm, priceText } from "../lib/attributes";

const form = (o: Record<string, string | string[]>) => [(k: string) => String(o[k] ?? ""), (k: string) => [o[k] ?? []].flat()] as const;

// only known keys and offered values survive; numbers, times and lists are cleaned
assert.deepEqual(attrsFromForm("Stay", ...form({ a_amenities: ["Wi-Fi", "Jacuzzi", "Wi-Fi"], a_checkIn: "12:00", a_checkOut: "25:00", a_rooms: " Deluxe \n\n Dorm bed ", a_hack: "x" })),
  { amenities: ["Wi-Fi"], rooms: ["Deluxe", "Dorm bed"], checkIn: "12:00" });
assert.deepEqual(attrsFromForm("Transport", ...form({ a_perKm: "18.55", a_vehicles: "SUV" })), { vehicles: ["SUV"], perKm: 18.6 });
for (const bad of ["0", "-3", "501", "abc", ""]) assert.equal(attrsFromForm("Transport", ...form({ a_perKm: bad })).perKm, undefined, bad);
assert.deepEqual(attrsFromForm("Travel", ...form({ a_difficulty: "Extreme" })), {});
assert.deepEqual(attrsFromForm("Nope", ...form({ a_amenities: "Wi-Fi" })), {});
assert.equal((attrsFromForm("Stay", ...form({ a_rooms: Array(20).fill("Room").join("\n") })).rooms as string[]).length, 12);
assert.ok(attrFields("Stay").length && attrFields("Food").length);
assert.deepEqual(parseAttrs("not json"), {});
assert.deepEqual(parseAttrs("[1]"), {});

// prices: whole rupees, "up to" optional and never below "from"
assert.deepEqual(priceFromForm("1200", ""), { priceFrom: 1200, priceTo: null });
assert.deepEqual(priceFromForm("1200", "2500"), { priceFrom: 1200, priceTo: 2500 });
assert.deepEqual(priceFromForm("", ""), { priceFrom: null, priceTo: null });
for (const [f, t] of [["2500", "1200"], ["", "900"], ["12.5", ""], ["0", ""], ["-1", ""], ["abc", ""]]) assert.equal(priceFromForm(f, t), null, `${f}-${t}`);
assert.equal(priceText(1200, null, "Stay"), "from ₹1,200 per night");
assert.equal(priceText(1200, 2500, "Stay"), "₹1,200 – ₹2,500 per night");
assert.equal(priceText(null, 2500, "Stay"), null);

// pin: near the destination only; empty clears; swapped lat/lng is caught
const chopta = { lat: 30.4833, lng: 79.0833 };
assert.deepEqual(pinFromForm("30.4901, 79.0911", chopta), { lat: 30.4901, lng: 79.0911 });
assert.deepEqual(pinFromForm("30.4901 79.0911", chopta), { lat: 30.4901, lng: 79.0911 });
assert.deepEqual(pinFromForm("  ", chopta), { lat: null, lng: null });
for (const bad of ["79.0911, 30.4901", "28.61, 77.21", "hello", "30.49", "30.49,79.09,1"]) assert.equal(pinFromForm(bad, chopta), null, bad);
assert.ok(Math.abs(kmBetween(chopta, { lat: 30.4897, lng: 79.2167 }) - 12.8) < 0.5, "Chopta to Tungnath ≈ 12.8 km");

console.log("attributes-check: all passed");
