import type { Prisma } from "@prisma/client";
import { pinFromForm } from "./attributes";
import { db } from "./db";
import { MAX_ALSO } from "./details";

// Shared by self-registration and sales-assisted registration. Returns what to fix when the form is invalid.
// New listings always start pending (BIZ-07); callers add ownerId or createdById.
export async function businessFromForm(fd: FormData): Promise<Prisma.BusinessUncheckedCreateInput | string> {
  const g = (k: string) => String(fd.get(k) ?? "").trim();
  const name = g("name"), wa = g("whatsapp");
  const [dest, cat] = await Promise.all([
    db.destination.findFirst({ where: { id: Number(g("destination")), published: true } }),
    db.category.findFirst({ where: { id: Number(g("category")), active: true } }),
  ]);
  const phone = g("phone") || wa;
  if (!name || !dest || !cat || !g("address")) return "Fill in the name, category, destination and address.";
  // the same caps as the owner's edit form and the import, which cut anything longer
  if (name.length > 100 || g("address").length > 200 || g("owner").length > 80 || g("description").length > 2000)
    return "Keep the name to 100 characters, the address to 200, the owner's name to 80 and the description to 2,000.";
  if (!/^\d{10}$/.test(wa) || !/^\d{10}$/.test(phone)) return "Phone and WhatsApp numbers are 10 digits.";
  if (g("description").length < 50) return "Describe your business in at least 50 characters.";
  // MAP-02: optional at sign-up, but if given it has to be near the destination
  const pin = pinFromForm(g("pin"), dest);
  if (!pin) return `The map pin has to be within 60 km of ${dest.name}.`;
  // BIZ-05: up to 4 other destinations it serves
  const also = [...new Set(fd.getAll("also").map(Number))].filter((n) => Number.isInteger(n) && n !== dest.id).slice(0, MAX_ALSO);
  return {
    slug: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${dest.slug}-${Date.now().toString(36)}`,
    name, description: g("description"), ownerName: g("owner"), whatsapp: "91" + wa, phone: "+91" + phone, ...pin, address: g("address"),
    destinationId: dest.id, categoryId: cat.id,
    alsoIn: { connect: await db.destination.findMany({ where: { id: { in: also }, published: true }, select: { id: true } }) },
  };
}
