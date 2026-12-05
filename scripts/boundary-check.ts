// Self-check for destination boundaries (MAP-09). Run: npx tsx scripts/boundary-check.ts
import assert from "node:assert/strict";
import { inside, parseBoundary, project } from "../lib/boundary";

const at = { lat: 30.5, lng: 79.5 };
const sq = [[79, 30], [80, 30], [80, 31], [79, 31], [79, 30]], hole = [[79.4, 30.4], [79.6, 30.4], [79.6, 30.6], [79.4, 30.6], [79.4, 30.4]];
const poly = { type: "Polygon", coordinates: [sq] };

// accepted shapes: bare, Feature, FeatureCollection, MultiPolygon
for (const g of [poly, { type: "Feature", geometry: poly, properties: {} }, { type: "FeatureCollection", features: [{ type: "Feature", geometry: poly }] }, { type: "MultiPolygon", coordinates: [[sq]] }])
  assert.ok(Array.isArray(parseBoundary(JSON.stringify(g), at)), JSON.stringify(g).slice(0, 40));

// refused: junk, points, short rings, out-of-range, swapped lat/lng (point lands outside)
for (const bad of ["nope", JSON.stringify({ type: "Point", coordinates: [79.5, 30.5] }), JSON.stringify({ type: "Polygon", coordinates: [[[79, 30], [80, 30], [79, 30]]] }),
  JSON.stringify({ type: "Polygon", coordinates: [[[79, 300], [80, 30], [80, 31], [79, 30]]] }), JSON.stringify({ type: "Polygon", coordinates: [sq.map(([a, b]) => [b, a])] })])
  assert.equal(typeof parseBoundary(bad, at), "string", bad.slice(0, 50));

// holes count as outside; point inside the hole is refused
assert.ok(inside([sq as [number, number][]], 79.5, 30.5));
assert.ok(!inside([sq, hole] as [number, number][][], 79.5, 30.5));
assert.equal(typeof parseBoundary(JSON.stringify({ type: "Polygon", coordinates: [sq, hole] }), at), "string");

// a huge OSM ring is thinned, still closed
const big = Array.from({ length: 6001 }, (_, i) => { const t = (i / 6000) * 2 * Math.PI; return [79.5 + 0.4 * Math.cos(t), 30.5 + 0.4 * Math.sin(t)]; });
const r = parseBoundary(JSON.stringify({ type: "Polygon", coordinates: [big] }), at) as [number, number][][];
assert.ok(r[0].length <= 1600 && r[0].at(-1)![0] === +big.at(-1)![0].toFixed(5));

// projection fits inside the box and keeps the square square (cos-latitude correction)
const { d, pt } = project([sq as [number, number][]], 640, 400, 36), [x0, y0] = pt(79, 31), [x1, y1] = pt(80, 30);
assert.ok(x0 >= 36 && x1 <= 604 && y0 >= 36 && y1 <= 364 && d.startsWith("M") && d.endsWith("Z"));
assert.ok(Math.abs((x1 - x0) / (y1 - y0) - Math.cos((30.5 * Math.PI) / 180)) < 0.01, "aspect");
console.log("boundary-check: all passed");
