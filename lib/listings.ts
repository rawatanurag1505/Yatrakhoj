// BIZ-10 duplicate detection and BIZ-09 bulk import of listings.
import { parseCsv } from "./crm";
import { db } from "./db";

// "Himalayan View Homestay" and "himalayan view home-stay" are the same name
export const nameKey = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9ऀ-ॿ]/g, "");

// Another listing with the same WhatsApp number, or the same name in the same destination
export async function duplicatesOf(b: { id?: number; name: string; whatsapp: string; destinationId: number }) {
  const list = await db.business.findMany({ where: { id: { not: b.id ?? 0 }, OR: [{ whatsapp: b.whatsapp }, { destinationId: b.destinationId }] }, select: { id: true, name: true, whatsapp: true, destinationId: true } });
  return list.filter((o) => o.whatsapp === b.whatsapp || nameKey(o.name) === nameKey(b.name));
}

// CSV columns: name, owner, mobile (10 digits), category, destination, address[, description]. A header row is skipped.
// Imported listings start pending and unclaimed; every row that isn't added is reported with its line number.
export async function importListings(text: string) {
  const [cats, dests] = await Promise.all([db.category.findMany({ where: { active: true } }), db.destination.findMany()]);
  const find = <T extends { name: string; slug: string }>(list: T[], v: string) => list.find((x) => [x.name, x.slug].some((k) => k.toLowerCase() === v.toLowerCase()));
  const skipped: string[] = [];
  let added = 0;
  for (const [n, r] of parseCsv(text).slice(0, 500).entries()) {
    if (n === 0 && /^name$/i.test(r[0])) continue;
    const [name = "", owner = "", mob = "", cat = "", dest = "", address = "", description = ""] = r;
    const mobile = mob.replace(/[\s-]/g, "").replace(/^(\+?91)(?=\d{10}$)/, ""), c = find(cats, cat), d = find(dests, dest);
    const why = !name ? "no name" : !owner ? "no owner name" : !/^\d{10}$/.test(mobile) ? "bad mobile" : !c ? `unknown category "${cat}"` : !d ? `unknown destination "${dest}"` : !address ? "no address" : "";
    if (why) { skipped.push(`line ${n + 1}: ${why}`); continue; }
    const listing = { name: name.slice(0, 100), whatsapp: "91" + mobile, destinationId: d!.id };
    const dup = (await duplicatesOf(listing))[0];
    if (dup) { skipped.push(`line ${n + 1}: ${name} looks like “${dup.name}”, which is already listed`); continue; }
    await db.business.create({ data: {
      ...listing, ownerName: owner.slice(0, 80), phone: "+91" + mobile, address: address.slice(0, 200), description: description.slice(0, 2000), categoryId: c!.id,
      slug: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}-${d!.slug}-${Date.now().toString(36)}${n}`,
    } });
    added++;
  }
  return { added, skipped };
}
