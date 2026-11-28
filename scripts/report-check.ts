// Self-check for the PDF export (ANL-07): the file is a well-formed PDF (every xref offset lands on its object) and carries the numbers.
// Uses the dev DB plus one throwaway event. Run: npx tsx --env-file=.env scripts/report-check.ts
import assert from "node:assert/strict";
import { istDay } from "../lib/analytics";
import { db } from "../lib/db";
import { pdf } from "../lib/pdf";
import { analyticsPdf } from "../lib/report";

const objects = (b: Buffer) => {
  const s = b.toString("latin1"), start = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(s)![1]);
  assert.ok(s.startsWith("%PDF-1.4") && s.slice(start).startsWith("xref\n"), "startxref points at xref");
  const offs = [...s.slice(start).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
  offs.forEach((o, i) => assert.ok(s.slice(o).startsWith(`${i + 1} 0 obj\n`), `xref entry ${i + 1} lands on its object`));
  const len = Number(/\/Length (\d+)/.exec(s)![1]), body = s.slice(s.indexOf("stream\n") + 7);
  assert.equal(body.indexOf("\nendstream"), len, "stream /Length is exact");
  return s;
};

async function main() {
  // text is escaped and non-Latin-1 can't break the file
  const t = objects(pdf([{ t: "text", x: 50, y: 700, s: "Café (Chopta) \\ ₹500 नमस्ते" }, { t: "rect", x: 50, y: 600, w: 10, h: 10 }]));
  assert.ok(t.includes("(Caf\xe9 \\(Chopta\\) \\\\ Rs 500 ??????) Tj"), "parens and backslash escaped, rupee spelled out, Hindi replaced");

  const b = await db.business.findFirstOrThrow({ include: { destination: true } }), now = Date.now(), tag = `rep${now.toString(36)}`;
  const ev = await db.event.create({ data: { type: "profile_view", businessId: b.id, day: istDay(now), sessionId: tag, dedupe: tag, device: "desktop", source: "direct" } });
  try {
    for (const p of ["today", "7d", "30d", "90d"] as const) {
      const s = objects(await analyticsPdf({ ...b, name: `Bob's (test) ${tag}` }, p));
      assert.ok(s.includes("Bob's \\(test\\)") && s.includes("Profile views") && s.includes("Where enquiries came from") && s.includes("How you compare with similar listings"), p);
    }
    console.log("report-check: all passed");
  } finally { await db.event.delete({ where: { id: ev.id } }); }
}
main().finally(() => db.$disconnect());
