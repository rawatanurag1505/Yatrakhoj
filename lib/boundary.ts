// MAP-09: destination boundary from pasted GeoJSON, drawn as an SVG outline (no map tiles, no map library)
export type Rings = [number, number][][];
const MAX_RING = 1500;

// Accepts a Polygon or MultiPolygon, bare or wrapped in a Feature / FeatureCollection (first feature).
// Returns rings of [lng, lat], or an error message.
export function parseBoundary(text: string, at: { lat: number; lng: number }): Rings | string {
  let g: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  try { g = JSON.parse(text); } catch { return "That isn't valid GeoJSON."; }
  if (g?.type === "FeatureCollection") g = g.features?.[0];
  if (g?.type === "Feature") g = g.geometry;
  const polys = g?.type === "Polygon" ? [g.coordinates] : g?.type === "MultiPolygon" ? g.coordinates : null;
  if (!Array.isArray(polys)) return "Paste a Polygon or MultiPolygon (a boundary, not a point or line).";
  const rings: Rings = [];
  for (const ring of polys.flat()) {
    if (!Array.isArray(ring) || ring.length < 4) return "Each ring needs at least 4 points.";
    if (!ring.every((p) => Array.isArray(p) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90 && p.every(Number.isFinite))) return "Coordinates must be [longitude, latitude] numbers.";
    // ponytail: keep every k-th point on huge OSM rings; use a real simplifier (Douglas-Peucker) if outlines look jagged
    const k = Math.ceil(ring.length / MAX_RING);
    rings.push(ring.filter((_: unknown, i: number) => i % k === 0 || i === ring.length - 1).map((p: number[]) => [+p[0].toFixed(5), +p[1].toFixed(5)] as [number, number]));
  }
  if (!rings.length) return "The boundary is empty.";
  // catches the wrong area, or latitude/longitude swapped
  if (!inside(rings, at.lng, at.lat)) return "The destination's own point isn't inside that boundary. Check it's the right place and the coordinates are [longitude, latitude].";
  return rings;
}

// even-odd ray casting over all rings, so holes count as outside
export function inside(rings: Rings, x: number, y: number) {
  let hit = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) hit = !hit;
  return hit;
}

// Fit into W×H with padding; longitude scaled by cos(latitude) so shapes aren't stretched
export function project(rings: Rings, W: number, H: number, pad: number) {
  const all = rings.flat(), lngs = all.map((p) => p[0]), lats = all.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...lngs), Math.max(...lngs), Math.min(...lats), Math.max(...lats)];
  const k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180), w = (x1 - x0) * k || 1e-9, h = y1 - y0 || 1e-9;
  const s = Math.min((W - 2 * pad) / w, (H - 2 * pad) / h), ox = (W - w * s) / 2, oy = (H - h * s) / 2;
  const pt = (lng: number, lat: number): [number, number] => [+(ox + (lng - x0) * k * s).toFixed(1), +(oy + (y1 - lat) * s).toFixed(1)];
  const d = rings.map((r) => "M" + r.map((p) => pt(p[0], p[1]).join(" ")).join("L") + "Z").join("");
  return { d, pt };
}
