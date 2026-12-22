import { db } from "./db";
import { tellAdmins } from "./settings";

// Signing in by OTP proves the mobile; it must be the WhatsApp or phone number shown on the listing
export const isListedNumber = (b: { whatsapp: string; phone: string }, mobile: string) => b.whatsapp === "91" + mobile || b.phone === "+91" + mobile;

// BIZ-11: public claim of an unowned listing. Needs the listed number, then admin approval.
// Conditional update: only while unowned with no other claim waiting, so two requests can't overwrite each other.
export async function requestClaim(user: { id: number; mobile: string }, businessId: number, now = new Date()) {
  const b = await db.business.findFirst({ where: { id: businessId, status: "approved", ownerId: null } });
  if (!b || !isListedNumber(b, user.mobile)) return false;
  const r = await db.business.updateMany({ where: { id: b.id, ownerId: null, OR: [{ claimById: null }, { claimById: user.id }] }, data: { claimById: user.id, claimAt: now } });
  if (r.count && b.claimById !== user.id) await tellAdmins("listing", `Ownership claim waiting for approval: ${b.name}`, "/admin/approvals");
  return r.count > 0;
}

// Approve hands it to the claimant (and voids any sales claim link); reject clears the request. Either is a no-op if it changed meanwhile.
export async function decideClaim(businessId: number, claimById: number, approve: boolean) {
  const r = await db.business.updateMany({ where: { id: businessId, ownerId: null, claimById },
    data: approve ? { ownerId: claimById, claimById: null, claimAt: null, claimToken: null } : { claimById: null, claimAt: null } });
  return r.count > 0;
}
