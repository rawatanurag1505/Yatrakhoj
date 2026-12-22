// DASH-05: sensitive edits on a live listing go to an admin first. Until then the public page keeps the old values.
import type { Business } from "@prisma/client";
import { db } from "./db";
import { kmBetween } from "./attributes";
import { notifyOwner } from "./inbox";
import { tellAdmins } from "./settings";

export const FIELDS = ["name", "categoryId", "phone", "whatsapp", "address", "lat", "lng"] as const;
export type Field = (typeof FIELDS)[number];
export type Patch = Partial<{ name: string; categoryId: number; phone: string; whatsapp: string; address: string; lat: number | null; lng: number | null }>;
type Live = Pick<Business, "id" | "status" | "name" | "categoryId" | "phone" | "whatsapp" | "address" | "lat" | "lng">;

export const parseFields = (json: string): Patch => { try { return JSON.parse(json) ?? {}; } catch { return {}; } };

// The owner's "basics" form. A 10-digit mobile is stored the way registration stores it (+91 / 91 prefix).
export async function basicsFromForm(g: (k: string) => string): Promise<Patch | string> {
  const name = g("name").slice(0, 100), address = g("address").slice(0, 200), phone = g("phone"), wa = g("whatsapp");
  if (!name || !address) return "Name and address can't be empty.";
  if (!/^\d{10}$/.test(phone) || !/^\d{10}$/.test(wa)) return "Phone and WhatsApp numbers are 10 digits.";
  const cat = await db.category.findFirst({ where: { id: Number(g("category")), active: true } });
  if (!cat) return "Choose a category.";
  return { name, address, phone: "+91" + phone, whatsapp: "91" + wa, categoryId: cat.id };
}

// A listing that isn't live yet takes the edit straight away (the admin reviews it all at approval). A live one queues it:
// values equal to the live ones drop out, so putting something back cancels that part of the request.
export async function proposeChange(b: Live, patch: Patch, byAdmin = false): Promise<"applied" | "queued" | "same"> {
  if (byAdmin || b.status !== "approved") { // an admin is the approver, so their own edit needn't wait
    const changed = FIELDS.some((k) => k in patch && patch[k] !== b[k]);
    if (changed) await db.business.update({ where: { id: b.id }, data: { ...patch, infoUpdatedAt: new Date() } });
    return changed ? "applied" : "same";
  }
  const row = await db.businessChange.findUnique({ where: { businessId: b.id } });
  const open: Patch = row?.status === "pending" ? parseFields(row.fields) : {}; // a rejected request is replaced, not extended
  for (const k of FIELDS) if (k in patch) { if (patch[k] === b[k]) delete open[k]; else (open as Record<string, unknown>)[k] = patch[k]; }
  if (!Object.keys(open).length) {
    if (row?.status === "pending") await db.businessChange.delete({ where: { businessId: b.id } });
    return "same";
  }
  const data = { fields: JSON.stringify(open), status: "pending", reason: null };
  await db.businessChange.upsert({ where: { businessId: b.id }, create: { businessId: b.id, ...data }, update: data });
  // only for a new request: further edits to one already waiting don't alert again
  if (row?.status !== "pending") await tellAdmins("listing", `Changes waiting for approval: ${(await db.business.findUniqueOrThrow({ where: { id: b.id }, select: { name: true } })).name}`, "/admin/approvals");
  return "queued";
}

// Admin approves: the values go live. A different category group means different details, so the old ones are cleared.
export async function approveChange(businessId: number): Promise<string | null> {
  const row = await db.businessChange.findUnique({ where: { businessId }, include: { business: { include: { category: true, destination: true } } } });
  if (!row || row.status !== "pending") return "Nothing to approve.";
  const p = parseFields(row.fields), b = row.business;
  const cat = p.categoryId ? await db.category.findFirst({ where: { id: p.categoryId, active: true } }) : b.category;
  if (!cat) return "That category is switched off.";
  if (p.lat != null && p.lng != null && kmBetween({ lat: p.lat, lng: p.lng }, b.destination) > 60) return "The pin is more than 60 km from the destination.";
  await db.$transaction([
    db.business.update({ where: { id: businessId }, data: { ...p, infoUpdatedAt: new Date(), ...(cat.groupName !== b.category.groupName && { attrs: "{}" }) } }),
    db.businessChange.delete({ where: { businessId } }),
  ]);
  await notifyOwner(businessId, "Your listing changes were approved and are now live.", `/dashboard/${businessId}?s=profile`);
  return null;
}

export async function rejectChange(businessId: number, reason: string) {
  const r = await db.businessChange.updateMany({ where: { businessId, status: "pending" }, data: { status: "rejected", reason } });
  if (r.count) await notifyOwner(businessId, `Your listing change wasn't approved: ${reason}`, `/dashboard/${businessId}?s=profile`);
  return r;
}
export const dismissChange = (businessId: number) => db.businessChange.deleteMany({ where: { businessId, status: "rejected" } });
