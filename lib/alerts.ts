import { db } from "./db";

export const KINDS = { road: "Road closure", yatra: "Yatra status", weather: "Weather warning" } as const;
export const KINDS_HI: Record<string, string> = { road: "सड़क बंद", yatra: "यात्रा स्थिति", weather: "मौसम चेतावनी" };

// a source link must be a plain web page: no javascript:, data: or relative links in a public banner
export const sourceOk = (v: string) => { try { return ["http:", "https:"].includes(new URL(v).protocol); } catch { return false; } };

// live now: site-wide (no destination, no region), this destination's own, and its region's (DEST-11).
// Home (no destination) gets only site-wide. The region clause is added only when the destination has one:
// a bare { regionId: null } would match every other destination's alerts.
export async function liveAlerts(destinationId: number | null, now = new Date()) {
  const regionId = destinationId ? (await db.destination.findUnique({ where: { id: destinationId }, select: { regionId: true } }))?.regionId : null;
  return db.travelAlert.findMany({
    where: { startsAt: { lte: now }, endsAt: { gt: now }, OR: [{ destinationId: null, regionId: null }, ...(destinationId ? [{ destinationId }] : []), ...(regionId ? [{ regionId }] : [])] },
    orderBy: { startsAt: "desc" },
  });
}
