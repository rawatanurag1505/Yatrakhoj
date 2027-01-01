import type { Prisma, User } from "@prisma/client";
import { audit } from "./admin";
import { endOfTodayIst } from "./crm";
import { db } from "./db";
import { ownBusinesses } from "./session";

// Enquiry follow-through (ENQ-12/13/15, REV-14). In-app only: the notification matrix (6.17) has no SMS for these
// events and there is no email provider yet. ponytail: add email/WhatsApp sends here once NOT-02/03 exist.
const DAY = 86400_000;
export const STALE_HOURS = 48;
// a review prompt shows from 3 days after the enquiry, for 60 days, so old enquiries don't all prompt at once
export const PROMPT = { afterDays: 3, forDays: 60 };

// ENQ-12/15: what the business should act on today
export async function attention(bid: number, now = new Date()) {
  const [due, stale] = await Promise.all([
    db.enquiry.findMany({ where: { businessId: bid, followUpAt: { lte: endOfTodayIst(now.getTime()) } }, orderBy: { followUpAt: "asc" } }),
    db.enquiry.findMany({ where: { businessId: bid, status: "new", createdAt: { lt: new Date(now.getTime() - STALE_HOURS * 3600_000) } }, orderBy: { createdAt: "asc" } }),
  ]);
  return { due, stale };
}

// The traveller's own enquiries, matched on mobile: callers must check mobileVerifiedAt first. Only fields that are safe to show them: no notes or follow-up.
export const myEnquiries = (mobile: string) => db.enquiry.findMany({
  where: { mobile }, orderBy: { createdAt: "desc" }, take: 50,
  select: { id: true, ref: true, createdAt: true, outcome: true, business: { select: { id: true, name: true, slug: true, status: true, destination: { select: { name: true } } } } },
});

// ENQ-13: scoped to the mobile, so a forged id from someone else changes nothing
export const setOutcome = (mobile: string, id: number, outcome: string) =>
  ["booked", "not_booked"].includes(outcome) ? db.enquiry.updateMany({ where: { id, mobile }, data: { outcome, outcomeAt: new Date() } }) : Promise.resolve({ count: 0 });

// REV-14: businesses to ask this traveller to review. One per business; not when they said Not booked on every enquiry there,
// not when they've reviewed it, never for a business they own or staff (same rule as submitReview).
export async function reviewPrompts(u: { id: number; mobile: string }, now = new Date()) {
  const list = await db.enquiry.findMany({
    where: { mobile: u.mobile, createdAt: { lte: new Date(now.getTime() - PROMPT.afterDays * DAY), gte: new Date(now.getTime() - (PROMPT.afterDays + PROMPT.forDays) * DAY) },
      business: { status: "approved", OR: [{ ownerId: null }, { ownerId: { not: u.id } }], staff: { none: { userId: u.id, pending: false } }, whatsapp: { not: `91${u.mobile}` }, reviews: { none: { userId: u.id } } } },
    select: { outcome: true, business: { select: { id: true, name: true, slug: true } } }, orderBy: { createdAt: "desc" },
  });
  const by = new Map<number, { name: string; slug: string; booked: boolean; skip: boolean }>();
  for (const e of list) {
    const x = by.get(e.business.id) ?? { ...e.business, booked: false, skip: true };
    x.booked ||= e.outcome === "booked";
    x.skip &&= e.outcome === "not_booked";
    by.set(e.business.id, x);
  }
  return [...by.values()].filter((x) => !x.skip);
}

export const LEAD_STATUSES = ["new", "contacted", "interested", "follow-up", "booked", "lost", "closed"];

// ENQ-12: the business's status, private note and follow-up date for one lead (null clears the date). Scoped through the owner/staff
// "enquiries" permission, so a forged id for another business updates nothing. Returns false when nothing was updated.
export async function updateLead(user: User, id: number, patch: { status?: string; note?: string; followUpAt?: Date | null }, businessId?: number) {
  if (patch.status !== undefined && !LEAD_STATUSES.includes(patch.status)) return false;
  const data = { ...(patch.status !== undefined && { status: patch.status }), ...(patch.note !== undefined && { note: patch.note.trim().slice(0, 1000) }), ...(patch.followUpAt !== undefined && { followUpAt: patch.followUpAt }) };
  if (!Object.keys(data).length) return false;
  const where = { id, ...(businessId && { businessId }), business: ownBusinesses(user, "enquiries") };
  const old = await db.enquiry.findFirst({ where, select: { status: true } });
  const done = (await db.enquiry.updateMany({ where, data })).count > 0;
  if (done && data.status && old && old.status !== data.status) await audit(user.id, "lead.status", `enquiry:${id}`, `${old.status} -> ${data.status}`);
  return done;
}

// ENQ-07: the inbox filters, shared by the dashboard list and its CSV download so both always show the same rows
export type LeadFilter = { status?: string; source?: string; from?: string; to?: string; q?: string };
const day = (d: string | undefined, time: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T${time}+05:30`) : undefined);
export function leadWhere(businessId: number, f: LeadFilter): Prisma.EnquiryWhereInput {
  const gte = day(f.from, "00:00:00.000"), lte = day(f.to, "23:59:59.999"), q = (f.q ?? "").trim().slice(0, 60);
  return { businessId, ...(LEAD_STATUSES.includes(f.status ?? "") && { status: f.status }), ...(f.source && { source: f.source }),
    ...((gte || lte) && { createdAt: { gte, lte } }), ...(q && { OR: [{ name: { contains: q, mode: "insensitive" } }, { mobile: { contains: q, mode: "insensitive" } }] }) };
}

// Names and trip details are typed by strangers: a leading = + - @ would run as a formula when the file is opened in a spreadsheet
export const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};
