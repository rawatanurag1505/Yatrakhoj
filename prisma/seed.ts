import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../lib/auth";
const db = new PrismaClient();
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const dests = [
  ["Kedarnath", 30.7352, 79.0669], ["Ukhimath", 30.5219, 79.0914], ["Chopta", 30.4833, 79.0833],
  ["Tungnath", 30.4897, 79.2167], ["Madhmaheswar", 30.6, 79.2],
] as const;
const cats = [
  ["Hotels", "Stay"], ["Homestays", "Stay"], ["Camps", "Stay"], ["Taxi", "Transport"],
  ["Trek Operators", "Travel"], ["Local Guides", "Travel"], ["Restaurants", "Food"],
] as const;

// Hindi names for the seed data. Reviewed by a native speaker? Not yet: have one check these before launch.
const hiDest: Record<string, string> = { Kedarnath: "केदारनाथ", Tungnath: "तुंगनाथ", Madhmaheswar: "मद्महेश्वर", Chopta: "चोपता", Ukhimath: "ऊखीमठ" };
const hiCat: Record<string, string> = { Hotels: "होटल", Homestays: "होमस्टे", Camps: "कैंप", Taxi: "टैक्सी", "Trek Operators": "ट्रेक ऑपरेटर", "Local Guides": "स्थानीय गाइड", Restaurants: "रेस्टोरेंट" };

async function main() {
  for (const [name, lat, lng] of dests)
    await db.destination.upsert({ where: { slug: slug(name) }, update: { nameHi: hiDest[name], overviewHi: hiDest[name] && `${hiDest[name]} हिमालयी यात्रा मार्ग का एक प्रमुख पड़ाव है।` }, create: { slug: slug(name), name, nameHi: hiDest[name], overviewHi: hiDest[name] && `${hiDest[name]} हिमालयी यात्रा मार्ग का एक प्रमुख पड़ाव है।`, lat, lng, overview: `${name} is a key stop on the Himalayan yatra circuit.` } });
  for (const [name, groupName] of cats)
    await db.category.upsert({ where: { slug: slug(name) }, update: { nameHi: hiCat[name] }, create: { slug: slug(name), name, nameHi: hiCat[name], groupName } });

  const d = Object.fromEntries((await db.destination.findMany()).map((x) => [x.slug, x.id]));
  const c = Object.fromEntries((await db.category.findMany()).map((x) => [x.slug, x.id]));
  const demo = [
    ["Himalayan View Homestay", "chopta", "homestays", 1200], ["Kedar Camps", "kedarnath", "camps", 1500],
    ["Ukhimath Heritage Hotel", "ukhimath", "hotels", 2500], ["Garhwal Taxi Service", "chopta", "taxi", 18],
    ["Tungnath Trek Co", "tungnath", "trek-operators", 3000], ["Madhmaheswar Guide Rawat", "madhmaheswar", "local-guides", 1000],
    ["Chopta Dhaba", "chopta", "restaurants", 150], ["Kedar Valley Hotel", "kedarnath", "hotels", 3200],
  ] as const;
  // two demo owners so per-business isolation can be tried by hand: 9999999999 owns the first half, 8888888888 the rest
  const owners = await Promise.all(["9999999999", "8888888888"].map((mobile) => db.user.upsert({ where: { mobile }, update: {}, create: { mobile, name: "Demo Owner" } })));
  for (const [i, [name, dest, cat, price]] of demo.entries()) {
    const s = `${slug(name)}-${dest}`, owner = owners[i < demo.length / 2 ? 0 : 1];
    await db.business.upsert({
      where: { slug: s }, update: { ownerId: owner.id },
      create: { slug: s, name, description: `${name}: trusted local business in ${dest}.`, ownerName: "Demo Owner", whatsapp: "91" + owner.mobile, phone: "+91" + owner.mobile, address: dest, priceFrom: price, status: "approved", destinationId: d[dest], categoryId: c[cat], ownerId: owner.id },
    });
  }

  const plans = [["free", "Free", 0], ["starter", "Starter", 50000], ["growth", "Growth", 100000], ["business", "Business", 200000], ["premium", "Premium", 500000]] as const;
  for (const [i, [key, name, pricePaise]] of plans.entries())
    await db.plan.upsert({ where: { key }, update: {}, create: { key, name, pricePaise, sort: i } });

  // PROMO-02 starter templates (admin can add, duplicate, schedule and switch them off later)
  const templates: [string, string | null, string, string, string][] = [
    ["Hotel Promotion", "hotels", "HOTEL OFFER", "Comfortable stays on the yatra route", "#1f4e46"],
    ["Homestay Promotion", "homestays", "HOMESTAY OFFER", "Stay with a local family in the hills", "#7a4b2a"],
    ["Taxi Promotion", "taxi", "TAXI SERVICE", "Safe hill drivers, on time every time", "#24476b"],
    ["Trek Promotion", "trek-operators", "TREK", "Guided treks with experienced locals", "#2f5d3a"],
    ["Tour Package", null, "TOUR PACKAGE", "All-inclusive package for your yatra", "#4b3a6b"],
    ["Restaurant Offer", "restaurants", "FOOD OFFER", "Hot meals after a long day on the trail", "#8a3b25"],
    ["Festival Offer", null, "FESTIVAL OFFER", "Special festive prices this season", "#9a2f4c"],
    ["Kedarnath Yatra", null, "KEDARNATH YATRA", "Plan your Kedarnath yatra with us", "#3a4a63"],
    ["Tungnath Trek", null, "TUNGNATH TREK", "Trek to the highest Shiva temple", "#2e5a55"],
    ["Chopta Trip", null, "CHOPTA TRIP", "Meadows, sunrise and snow peaks at Chopta", "#35603f"],
    ["Madhmaheswar Yatra", null, "MADHMAHESWAR YATRA", "The quiet trail to Madhmaheswar", "#5a4630"],
  ];
  if (!(await db.template.count()))
    await db.template.createMany({ data: templates.map(([name, category, eyebrow, headline, accent]) => ({ name, category, eyebrow, headline, accent })) });

  const { ADMIN_MOBILE = "9000000000", ADMIN_PASSWORD } = process.env;
  if (!ADMIN_PASSWORD) return console.warn("ADMIN_PASSWORD not set, skipping admin user");
  const passwordHash = hashPassword(ADMIN_PASSWORD);
  await db.user.upsert({ where: { mobile: ADMIN_MOBILE }, update: { isAdmin: true, passwordHash }, create: { mobile: ADMIN_MOBILE, name: "Admin", isAdmin: true, passwordHash } });
}
main().finally(() => db.$disconnect());
