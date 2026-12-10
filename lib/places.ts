import { db } from "./db";

// DEST-11: region > destination > locality
export const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// The locality must belong to the listing's own destination, so a forged id can't tag a listing into another
// destination's filter. null clears it. Returns false when refused.
export async function setLocality(businessId: number, localityId: number | null) {
  const b = await db.business.findUnique({ where: { id: businessId }, select: { destinationId: true } });
  if (!b) return false;
  if (localityId !== null) {
    const l = await db.locality.findUnique({ where: { id: localityId } });
    if (l?.destinationId !== b.destinationId) return false;
  }
  await db.business.update({ where: { id: businessId }, data: { localityId } });
  return true;
}

// "30.52° N, 79.15° E", shown on destination cards and pages
const fmt = (v: number, pos: string, neg: string) => `${Math.abs(v).toFixed(2)}° ${v >= 0 ? pos : neg}`;
export const coords = (lat: number, lng: number) => `${fmt(lat, "N", "S")}, ${fmt(lng, "E", "W")}`;
