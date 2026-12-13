// Lead filters and CSV safety, registration pin/phone/areas, editable choice lists, private originals, static pages.
// Run: npx tsx scripts/must-check.ts
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { attrsFromForm, attrFields, facilityList } from "../lib/attributes";
import { indexFor, PAGE_KIND, savePost } from "../lib/blog";
import { businessFromForm } from "../lib/business";
import { choices, saveChoices } from "../lib/choices";
import { db } from "../lib/db";
import { csvCell, leadWhere } from "../lib/leads";
import { deletePhotoFiles, ORIGINAL_DIR, processPhoto, UPLOAD_DIR } from "../lib/photos";

(async () => {
  assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(csvCell("Ravi, K"), '"Ravi, K"');
  const w = leadWhere(5, { status: "nope", from: "2026-01-02", to: "bad", q: " ravi " });
  assert.ok(w.businessId === 5 && !("status" in w) && w.OR?.length === 2);
  assert.equal((w.createdAt as { gte: Date }).gte.toISOString(), "2026-01-01T18:30:00.000Z"); // midnight in India

  const [d, other] = await db.destination.findMany({ where: { published: true }, take: 2 }), cat = await db.category.findFirstOrThrow({ where: { active: true } });
  const form = (extra: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries({ name: "Zz Must", whatsapp: "9300000021", description: "A test description long enough to pass the fifty character rule.", address: "Road", category: String(cat.id), destination: String(d.id), ...extra })) f.set(k, v); return f; };
  const plain = await businessFromForm(form({}));
  assert.ok(typeof plain === "object" && plain.phone === "+919300000021" && plain.lat === null, "phone defaults to WhatsApp, no invented pin");
  const full = await businessFromForm(form({ phone: "9300000022", pin: `${d.lat}, ${d.lng}`, also: String(other.id) }));
  assert.ok(typeof full === "object" && full.phone === "+919300000022" && full.lat != null);
  assert.equal(typeof (await businessFromForm(form({ pin: "12.0, 77.0" }))), "string", "pin far from the destination");
  assert.equal(typeof (await businessFromForm(form({ phone: "123" }))), "string");

  const key = "Stay.amenities", before = await db.setting.findUnique({ where: { key: `options.${key}` } });
  try {
    assert.equal(await saveChoices("Stay.rooms", "x"), false, "not a choice list");
    await saveChoices(key, "Sauna\n\nSauna\nWi-Fi");
    const c = await choices();
    assert.deepEqual(c[key], ["Sauna", "Wi-Fi"]);
    assert.ok(facilityList(c).includes("Sauna") && attrFields("Stay", c).length === attrFields("Stay").length);
    assert.deepEqual(attrsFromForm("Stay", () => "", (k) => (k === "a_amenities" ? ["Sauna", "Parking"] : []), c).amenities, ["Sauna"]);
    await saveChoices(key, "");
    assert.ok(!(await choices())[key]);
  } finally {
    await db.setting.deleteMany({ where: { key: `options.${key}` } });
    if (before) await db.setting.create({ data: { key: before.key, value: before.value } });
  }

  const png = await sharp({ create: { width: 900, height: 700, channels: 3, background: "#333" } }).png().toBuffer();
  const id = await processPhoto(png), original = path.join(ORIGINAL_DIR, `${id}.png`);
  assert.ok(existsSync(original) && existsSync(path.join(UPLOAD_DIR, `${id}.webp`)) && !existsSync(path.join(UPLOAD_DIR, `${id}.png`)));
  await deletePhotoFiles(id);
  assert.ok(!existsSync(original) && !existsSync(path.join(UPLOAD_DIR, `${id}.webp`)));

  const post = (await savePost(null, { title: "Zz Must page", slug: "zz-must-page", excerpt: "", body: "x", destinationId: null, status: "published", publishedAt: null, kind: PAGE_KIND }, 1))!;
  try {
    const now = new Date(Date.now() + 1000);
    assert.ok(!(await indexFor("en", now)).some((p) => p.id === post.id), "static pages stay out of the article list");
    assert.ok((await indexFor("en", now, PAGE_KIND)).some((p) => p.id === post.id));
  } finally { await db.post.delete({ where: { id: post.id } }); }
  console.log("must-check ok");
})();
