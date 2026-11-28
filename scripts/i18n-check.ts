import assert from "node:assert/strict";
import { db } from "../lib/db";
import { waUrl } from "../lib/enquiry";
import { nm, ov, tr } from "../lib/i18n";

async function main() {
  // missing Hindi falls back to English, never blank
  assert.equal(tr("en", "Search"), "Search");
  assert.equal(tr("hi", "Search"), "खोजें");
  assert.equal(tr("hi", "no such key"), "no such key");
  assert.equal(nm("hi", { name: "Chopta", nameHi: null }), "Chopta");
  assert.equal(nm("hi", { name: "Chopta", nameHi: "चोपता" }), "चोपता");
  assert.equal(nm("en", { name: "Chopta", nameHi: "चोपता" }), "Chopta");
  assert.equal(ov("hi", { overview: "x", overviewHi: "" }), "x");

  // ENQ-14: Hindi WhatsApp message, English stays as before
  const biz = { name: "Hill Stay", whatsapp: "919999999999" }, p = { name: "Ravi", ref: "YK1", details: { checkin: "2026-12-01", guests: "2" } };
  const msg = (l?: "hi") => decodeURIComponent(waUrl(biz, { ...p, lang: l }).split("text=")[1]);
  assert.match(msg(), /^Hi Hill Stay, I found you on YatraKhoj\.\ncheckin: 2026-12-01/);
  assert.match(msg("hi"), /^नमस्ते Hill Stay.*\nचेक-इन: 2026-12-01\nमेहमान: 2\nनाम: Ravi\nसंदर्भ: YK1$/);

  // seeded Hindi names exist and Devanagari search finds them
  const d = await db.destination.findFirst({ where: { nameHi: { contains: "चोपता" } } });
  assert.equal(d?.name, "Chopta");
  const c = await db.category.findFirst({ where: { nameHi: { contains: "होमस्टे" } } });
  assert.equal(c?.name, "Homestays");
  console.log("i18n-check: all passed");
}
main().finally(() => db.$disconnect());
