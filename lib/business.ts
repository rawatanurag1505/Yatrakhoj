import type { Prisma } from "@prisma/client";
import { db } from "./db";

// Shared by self-registration and sales-assisted registration. Returns null when the form is invalid.
// New listings always start pending (BIZ-07); callers add ownerId or createdById.
export async function businessFromForm(fd: FormData): Promise<Prisma.BusinessUncheckedCreateInput | null> {
  const g = (k: string) => String(fd.get(k) ?? "").trim();
  const name = g("name"), wa = g("whatsapp");
  const [dest, cat] = await Promise.all([
    db.destination.findFirst({ where: { id: Number(g("destination")), published: true } }),
    db.category.findFirst({ where: { id: Number(g("category")), active: true } }),
  ]);
  if (!name || !dest || !cat || !/^\d{10}$/.test(wa) || !g("address")) return null;
  return {
    slug: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${dest.slug}-${Date.now().toString(36)}`,
    name, description: g("description"), ownerName: g("owner"), whatsapp: "91" + wa, phone: "+91" + wa, address: g("address"),
    destinationId: dest.id, categoryId: cat.id,
  };
}
