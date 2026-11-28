// Self-check for the creative generator (PROMO-04/05/06/08/11/12). Run: npx tsx --env-file=.env scripts/creative-check.ts
// Set CREATIVE_OUT=<dir> to also write the rendered images for a visual check.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { db } from "../lib/db";
import { blocked, caption, Inputs, monthStart, quotaUsed, renderCreative, SIZES, type Size } from "../lib/creative";

const longest: Inputs = { headline: "Diwali special: 25% off all deluxe rooms plus free breakfast!".slice(0, 60), price: 12499, validTill: "2026-12-15",
  highlights: ["Heated rooms with valley view", "Free parking for cars & bikes", "Home-cooked Garhwali meals"], cta: "whatsapp" };
assert.equal(Inputs.safeParse(longest).success, true);
assert.equal(Inputs.safeParse({ ...longest, headline: "x".repeat(61) }).success, false, "headline max 60");
assert.equal(blocked({ ...longest, headline: "Cheapest rooms, guaranteed darshan" }), true);
assert.equal(blocked(longest), false);
assert.equal(monthStart(Date.parse("2026-11-30T18:45:00Z")).toISOString(), "2026-11-30T18:30:00.000Z", "IST month rolls over at 18:30 UTC");

async function main() {
  const b = { name: "Madhmaheswar Riverside Heritage Homestay & Camping Co", phone: "+919876543210", whatsapp: "919876543210", logo: null, destination: { name: "Madhmaheswar" } };
  const t = { eyebrow: "MADHMAHESWAR YATRA", accent: "#5a4630" };
  for (const size of Object.keys(SIZES) as Size[])
    for (const fmt of ["png", "jpg"] as const) {
      const buf = await renderCreative(b, t, longest, size, fmt), meta = await sharp(buf).metadata();
      assert.deepEqual([meta.width, meta.height, meta.format], [...SIZES[size], fmt === "jpg" ? "jpeg" : "png"], `${size} ${fmt}`);
      if (process.env.CREATIVE_OUT) await writeFile(path.join(process.env.CREATIVE_OUT, `creative-${size}.${fmt}`), buf);
    }
  const cap = caption({ ...b, category: { name: "Homestays" } }, longest, "https://yatrakhoj.in/go/abc12345");
  assert.ok(cap.includes("https://yatrakhoj.in/go/abc12345") && cap.includes("#Madhmaheswar #Homestays") && cap.includes("From ₹12,499"));

  // quota counts generated creatives this IST month only, not drafts or plain links
  const biz = await db.business.findFirstOrThrow(), tpl = await db.template.findFirstOrThrow(), tag = `chk${Date.now()}`;
  const before = await quotaUsed(biz.id);
  await db.campaign.createMany({ data: [
    { businessId: biz.id, name: tag, code: tag + "a", templateId: tpl.id, status: "active" },
    { businessId: biz.id, name: tag, code: tag + "b", templateId: tpl.id, status: "draft" },
    { businessId: biz.id, name: tag, code: tag + "c", status: "active" },
    { businessId: biz.id, name: tag, code: tag + "d", templateId: tpl.id, status: "active", createdAt: new Date(monthStart().getTime() - 1) },
  ] });
  try { assert.equal(await quotaUsed(biz.id), before + 1); }
  finally { await db.campaign.deleteMany({ where: { name: tag } }); }
}
main().then(() => console.log("creative-check: all passed")).finally(() => db.$disconnect());
