// DEST-02..09: content parsing, the 180-day review flag and the weather reader (no network).
import assert from "node:assert/strict";
import { hiddenSet, isStale, lines, niceDay, parseWeather, rows, skyText } from "../lib/destination";

assert.deepEqual(rows("Road | Delhi | 450 km | 10 hours\n\n  Rail | Haridwar | 200 km "), [["Road", "Delhi", "450 km", "10 hours"], ["Rail", "Haridwar", "200 km"]]);
assert.deepEqual(lines(" a \n\n b "), ["a", "b"]);
assert.deepEqual([...hiddenSet("tips,faqs")], ["tips", "faqs"]);
assert.equal(hiddenSet("").size, 0);
const now = Date.parse("2026-12-10T00:00:00Z");
assert.equal(isStale(new Date(now - 179 * 86400_000), now), false);
assert.equal(isStale(new Date(now - 181 * 86400_000), now), true);
assert.equal(niceDay("2026-10-01"), "1 Oct 2026");
assert.equal(niceDay("last week"), "last week");
assert.equal(skyText(0), "Clear");
assert.equal(skyText(61), "Rain");
assert.equal(skyText(95), "Thunderstorm");
const w = parseWeather({ current: { temperature_2m: 11.6, weather_code: 3, time: "2026-12-10T09:15" }, daily: { time: ["2026-12-10", "2026-12-11"], weather_code: [3, 71], temperature_2m_min: [4.2, 2], temperature_2m_max: [12.4, 8] } });
assert.deepEqual(w?.now, { temp: 12, sky: "Partly cloudy", at: "2026-12-10T09:15" });
assert.deepEqual(w?.days[1], { day: "2026-12-11", sky: "Snow", min: 2, max: 8 });
assert.equal(parseWeather({}), null, "a bad reply gives the fallback");
console.log("destination-check ok");
