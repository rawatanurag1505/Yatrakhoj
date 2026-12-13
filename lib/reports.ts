// PROF-08 / MEDIA-08: visitors report a listing or a photo; admins see them grouped by item. No sign-in needed, so this is a trust boundary.
import { digest } from "./auth";
import { db } from "./db";

export const REASONS = ["Wrong information", "Permanently closed", "Inappropriate content", "Fake or not genuine", "Something else"];
export const MAX_PER_DAY = 5;

export async function fileReport(o: { slug: string; photoId: number | null; reason: string; note: string; ip: string }): Promise<string> {
  if (!REASONS.includes(o.reason)) return "Choose a reason.";
  const b = await db.business.findFirst({ where: { slug: o.slug, status: "approved" }, select: { id: true } });
  if (!b || (o.photoId && !(await db.photo.findFirst({ where: { id: o.photoId, businessId: b.id } })))) return "That listing isn't available.";
  const ipHash = digest(`report:${o.ip}`), thanks = "Thanks. Our team will check it.";
  // one open report per visitor per item, and a daily cap, so one person can't flood the queue
  if (await db.report.findFirst({ where: { ipHash, businessId: b.id, photoId: o.photoId, resolvedAt: null } })) return thanks;
  if ((await db.report.count({ where: { ipHash, createdAt: { gt: new Date(Date.now() - 86400_000) } } })) >= MAX_PER_DAY) return "You've sent several reports today. Please contact us instead.";
  await db.report.create({ data: { businessId: b.id, photoId: o.photoId, reason: o.reason, note: o.note.trim().slice(0, 300), ipHash } });
  return thanks;
}

export async function openReports() {
  const list = await db.report.findMany({ where: { resolvedAt: null }, orderBy: { createdAt: "asc" }, include: { business: { select: { name: true, slug: true, photos: true } } } });
  const groups = new Map<string, { businessId: number; photoId: number | null; name: string; slug: string; photo: string | null; reasons: Record<string, number>; notes: string[]; count: number; since: Date }>();
  for (const r of list) {
    const key = `${r.businessId}:${r.photoId ?? ""}`;
    const g = groups.get(key) ?? { businessId: r.businessId, photoId: r.photoId, name: r.business.name, slug: r.business.slug, photo: r.business.photos.find((p) => p.id === r.photoId)?.file ?? null, reasons: {}, since: r.createdAt, notes: [], count: 0 };
    g.count++; g.reasons[r.reason] = (g.reasons[r.reason] ?? 0) + 1;
    if (r.note) g.notes.push(r.note);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

export const resolveReports = (businessId: number, photoId: number | null) => db.report.updateMany({ where: { businessId, photoId, resolvedAt: null }, data: { resolvedAt: new Date() } });
