import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "./db";
import { decrypt, encrypt, keyFrom } from "./seal";

// 6.12 Phase 2: verification is a badge on an approved listing, earned by checks and never sold.
// VER-10: files are encrypted with DOCS_KEY into private/verification, a folder nothing serves; without the key, uploads are off.
export const DIR = path.join(process.cwd(), "private", "verification");
const key = () => keyFrom("DOCS_KEY");
export const docsReady = () => !!key();
export const MAX_BYTES = 10 * 1024 * 1024;
export const PREMISES = "Premises photo"; // VER-06 geo-tagged photo; stored as uploaded so the GPS tag survives
export const LOCATION = { maps: "Address and pin checked on Google Maps", photo: "Geo-tagged photo of the premises", video: "Video call at the premises" } as const;
const DAY = 86400_000, YEAR = 365 * DAY;
// VER-10 retention: rejected files are deleted 90 days after review; the rest 1 year after the business stops being verified.
// The row (kind, status, dates) stays as history; only the file goes.
export const RETENTION = { rejectedDays: 90, afterEndDays: 365 };

// VER-05: an admin can set the list per category (one per line); otherwise the default for its group
const DEFAULT_DOCS: Record<string, string[]> = {
  Stay: ["GST certificate or Udyam registration", "Trade licence", "Tourism department registration"],
  Transport: ["Vehicle registration (RC)", "Commercial permit", "Driving licence"],
  Travel: ["Owner ID proof", "Guide or operator licence"],
  Food: ["FSSAI licence", "Trade licence"],
};
export const requiredDocs = (c: { docs: string; groupName: string }) => {
  const own = c.docs.split("\n").map((x) => x.trim()).filter(Boolean);
  return own.length ? own : DEFAULT_DOCS[c.groupName] ?? ["Owner ID proof"];
};

// Only these by content, whatever the file name says (no SVG/HTML that could run script)
export function sniff(b: Buffer) {
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

export async function storeDoc(data: Buffer) {
  const k = key();
  if (!k) throw new Error("Document upload is not set up (DOCS_KEY).");
  const name = randomBytes(16).toString("hex");
  await mkdir(DIR, { recursive: true });
  await writeFile(path.join(DIR, name), encrypt(data, k));
  return name;
}
export const readDoc = async (name: string) => decrypt(await readFile(path.join(DIR, path.basename(name))), key()!);
export const removeDoc = (name: string) => rm(path.join(DIR, path.basename(name)), { force: true });

export const isVerified = (b: { verifiedUntil: Date | null }, now = new Date()) => !!b.verifiedUntil && b.verifiedUntil > now;

// Required kinds still lacking an accepted, unexpired document
export async function missingDocs(bid: number, cat: { docs: string; groupName: string }, now = new Date()) {
  const ok = await db.verificationDoc.findMany({ where: { businessId: bid, status: "accepted", file: { not: null }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }, select: { kind: true } });
  return requiredDocs(cat).filter((k) => !ok.some((d) => d.kind === k));
}

// VER-07/08: refused unless the listing is approved, every required document is accepted and the location was checked
export async function grant(bid: number, reviewerId: number, location: string, notes: string, now = new Date()) {
  const b = await db.business.findUnique({ where: { id: bid }, include: { category: true } });
  if (!b || b.status !== "approved") return "Only an approved listing can be verified.";
  if (!(location in LOCATION)) return "Record how the location was checked.";
  const missing = await missingDocs(bid, b.category, now);
  if (missing.length) return `Still needed: ${missing.join(", ")}.`;
  const docs = await db.verificationDoc.findMany({ where: { businessId: bid, status: "accepted" }, select: { kind: true } });
  const expiresAt = new Date(now.getTime() + YEAR);
  await endVerification(bid, "Re-verified", now);
  await db.verification.create({ data: { businessId: bid, reviewerId, location, notes, docs: [...new Set(docs.map((d) => d.kind))].join(", "), grantedAt: now, expiresAt } });
  await db.business.update({ where: { id: bid }, data: { verifiedAt: now, verifiedUntil: expiresAt } });
  return null;
}

// VER-09: suspension, revocation or an expired document. History rows are closed, never deleted.
export async function endVerification(bid: number, reason: string, now = new Date()) {
  await db.verification.updateMany({ where: { businessId: bid, endedAt: null }, data: { endedAt: now, endReason: reason } });
  await db.business.update({ where: { id: bid }, data: { verifiedUntil: null } });
}

// Daily: lapse on document expiry or the yearly due date, then apply retention. Returns log lines.
export async function verificationJob(now = new Date()) {
  const log: string[] = [];
  const expired = await db.verificationDoc.findMany({ where: { status: "accepted", expiresAt: { lte: now }, business: { verifiedUntil: { gt: now } } }, select: { businessId: true, kind: true } });
  for (const d of expired) { await endVerification(d.businessId, `Document expired: ${d.kind}`, now); log.push(`verification ended business:${d.businessId} (document expired)`); }
  const due = await db.verification.findMany({ where: { endedAt: null, expiresAt: { lte: now } } });
  for (const v of due) { await endVerification(v.businessId, "Annual re-verification due", now); log.push(`verification due business:${v.businessId}`); }

  const old = await db.verificationDoc.findMany({
    where: { file: { not: null }, OR: [{ status: "rejected", reviewedAt: { lt: new Date(now.getTime() - RETENTION.rejectedDays * DAY) } }, { status: { not: "rejected" }, createdAt: { lt: new Date(now.getTime() - RETENTION.afterEndDays * DAY) } }] },
    include: { business: { select: { verifiedUntil: true, verifications: { select: { endedAt: true, expiresAt: true }, orderBy: { grantedAt: "desc" }, take: 1 } } } },
  });
  for (const d of old) {
    if (d.status !== "rejected") {
      if (isVerified(d.business, now)) continue; // still backing a live badge
      const v = d.business.verifications[0], ended = v ? v.endedAt ?? v.expiresAt : d.createdAt;
      if (ended.getTime() > now.getTime() - RETENTION.afterEndDays * DAY) continue;
    }
    await removeDoc(d.file!);
    await db.verificationDoc.update({ where: { id: d.id }, data: { file: null } });
    log.push(`retention: deleted document file doc:${d.id}`);
  }
  return log;
}
