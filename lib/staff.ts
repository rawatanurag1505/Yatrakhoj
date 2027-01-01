import type { User } from "@prisma/client";
import { audit } from "./admin";
import { otpOn } from "./auth";
import { db } from "./db";
import { notifyUsers } from "./inbox";
import { limit } from "./limit";
import type { Result } from "./media";
import { ownBusinesses, PERMS, type Perm } from "./session";

// Who else may work on a business (RBAC-04/07). Owner or admin only: staff can't see or change the staff list.
export const PERM_LABEL: Record<Perm, string> = { enquiries: "Leads", photos: "Photos", reviews: "Review replies" };
const NOT_FOUND: Result = { ok: false, message: "Not found.", notFound: true };
const fail = (message: string): Result => ({ ok: false, message });
const ownerOf = (user: User, id: number) => db.business.findFirst({ where: { id, ...ownBusinesses(user) } });

export async function listStaff(user: User, id: number) {
  if (!(await ownerOf(user, id))) return null;
  return db.businessStaff.findMany({ where: { businessId: id }, orderBy: { id: "asc" }, include: { user: { select: { mobile: true, name: true } } } });
}

// Invites a staff member, or updates the permissions of one. The person must already have an account (creating one here would
// reserve their number) and gets no access until they accept.
export async function setStaff(user: User, id: number, mobile: string, perms: Perm[]) {
  const b = await ownerOf(user, id);
  if (!b) return NOT_FOUND;
  const clean = PERMS.filter((p) => perms.includes(p));
  if (!/^\d{10}$/.test(mobile)) return fail("Enter a 10-digit mobile number.");
  if (!clean.length) return fail("Give at least one permission.");
  if (!(await limit(`staff:${user.id}`, 20, 3600_000))) return fail("Too many staff changes. Try again later.");
  const s = await db.user.findUnique({ where: { mobile } });
  if (!s) return fail("No account uses that number yet. Ask them to sign up first, then add them.");
  if (s.id === b.ownerId) return fail("That's the owner's own number.");
  const row = await db.businessStaff.upsert({ where: { businessId_userId: { businessId: id, userId: s.id } }, create: { businessId: id, userId: s.id, perms: clean.join(","), pending: true }, update: { perms: clean.join(",") } });
  if (row.pending) await notifyUsers([s.id], `${b.name} asked you to join as staff.`, "/dashboard");
  await audit(user.id, "staff.set", `business:${id}`, `user:${s.id} ${clean.join(",")}`); // RBAC-07
  const what = clean.map((p) => PERM_LABEL[p]).join(", ");
  return { ok: true, message: row.pending ? `Invite sent to ${mobile}. They can manage ${what} once they accept it on their dashboard.${s.mobileVerifiedAt ? "" : " This number was never confirmed by SMS: check with them that the account is theirs."}` : `Staff ${mobile} can now manage: ${what}.` } as Result;
}

// The invited person's side: accept, or say no (also how an unanswered invite goes away)
export const myInvites = (userId: number) => db.businessStaff.findMany({ where: { userId, pending: true }, include: { business: { select: { name: true } } } });
export async function answerInvite(user: User, id: number, accept: boolean) {
  if (accept && otpOn() && !user.mobileVerifiedAt) return false; // invites go to a number, so it has to be theirs
  const where = { businessId: id, userId: user.id, pending: true };
  const { count } = accept ? await db.businessStaff.updateMany({ where, data: { pending: false } }) : await db.businessStaff.deleteMany({ where });
  if (count) await audit(user.id, accept ? "staff.accept" : "staff.decline", `business:${id}`, `user:${user.id}`);
  return count > 0;
}

export async function removeStaff(user: User, id: number, userId: number) {
  if (!(await ownerOf(user, id))) return NOT_FOUND;
  if (!(await db.businessStaff.deleteMany({ where: { businessId: id, userId } })).count) return NOT_FOUND;
  await audit(user.id, "staff.remove", `business:${id}`, `user:${userId}`);
  return { ok: true, message: "Staff member removed." } as Result;
}
