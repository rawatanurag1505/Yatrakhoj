// Self-check for the owner guides (DASH-12). Run: npx tsx scripts/help-check.ts
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { GUIDES } from "../lib/help";

const DEV = /[ऀ-ॿ]/;
assert.equal(new Set(GUIDES.map((g) => g.id)).size, GUIDES.length, "unique anchors");
for (const g of GUIDES) for (const [en, hi] of [g.title, ...g.steps]) {
  assert.ok(en.trim() && !DEV.test(en), `English missing or not English: ${g.id}`);
  assert.ok(DEV.test(hi), `Hindi missing: ${g.id} / ${en.slice(0, 40)}`);
}

// every “label” quoted in an English step still exists somewhere in the UI source, so guides can't drift from the screens
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []);
const src = [...files("app"), ...files("components"), "lib/i18n.ts"].map((f) => readFileSync(f, "utf8")).join("\n").toLowerCase();
const labels = GUIDES.flatMap((g) => g.steps.flatMap(([en]) => [...en.matchAll(/“([^”]+)”/g)].map((m) => m[1].replace(/…$/, ""))));
assert.ok(labels.length > 10);
for (const l of labels) assert.ok(src.includes(l.toLowerCase()), `guide quotes “${l}” but the app no longer shows it`);
console.log(`help-check: all passed (${GUIDES.length} guides, ${labels.length} labels found in the UI)`);
