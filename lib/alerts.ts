import { db } from "./db";

export const KINDS = { road: "Road closure", yatra: "Yatra status", weather: "Weather warning" } as const;
export const KINDS_HI: Record<string, string> = { road: "सड़क बंद", yatra: "यात्रा स्थिति", weather: "मौसम चेतावनी" };

// a source link must be a plain web page: no javascript:, data: or relative links in a public banner
export const sourceOk = (v: string) => { try { return ["http:", "https:"].includes(new URL(v).protocol); } catch { return false; } };

// live now, for this destination plus site-wide ones; home (no destination) gets only site-wide
export const liveAlerts = (destinationId: number | null, now = new Date()) => db.travelAlert.findMany({
  where: { startsAt: { lte: now }, endsAt: { gt: now }, OR: [{ destinationId: null }, ...(destinationId ? [{ destinationId }] : [])] },
  orderBy: { startsAt: "desc" },
});
