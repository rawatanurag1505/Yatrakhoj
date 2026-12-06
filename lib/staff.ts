import type { User } from "@prisma/client";
import { audit } from "./admin";
import { db } from "./db";
import type { Result } from "./media";
import { ownBusinesses, PERMS, type Perm } from "./session";

// Who else may work on a business (RBAC-04/07), for the dashboard and the app API. Owner or admin only: staff can't see or change the staff list.
export const PERM_LABEL: Record<Perm, string> = { enquiries: "Leads", photos: "Photos", reviews: "Review replies" };
const NOT_FOUND: Result = { ok: false, message: "Not found.", notFound: true };
const fail = (message: string): Result => ({ ok: false, message });
const ownerOf = (user: User, id: number) => db.business.findFirst({ where: { id, ...ownBusinesses(user) } });

export async function listStaff(user: User, id: number) {
  if (!(await ownerOf(user, id))) return null;
  return db.businessStaff.findMany({ where: { businessId: id }, orderBy: { id: "asc" }, include: { user: { select: { mobile: true, name: true } } } });
}

// Adds a staff member, or updates the permissions of an existing one. The account is created now if needed; the person signs in later with an OTP to that number.
export async function setStaff(user: User, id: number, mobile: string, perms: Perm[]) {
  const b = await ownerOf(user, id);
  if (!b) return NOT_FOUND;
  const clean = PERMS.filter((p) => perms.includes(p));
  if (!/^\d{10}$/.test(mobile)) return fail("Enter a 10-digit mobile number.");
  if (!clean.length) return fail("Give at least one permission.");
  const u = await db.user.findUnique({ where: { mobile } });
  if (u?.id === b.ownerId) return fail("That's the owner's own number.");
  const s = u ?? (await db.user.create({ data: { mobile } }));
  await db.businessStaff.upsert({ where: { businessId_userId: { businessId: id, userId: s.id } }, create: { businessId: id, userId: s.id, perms: clean.join(",") }, update: { perms: clean.join(",") } });
  await audit(user.id, "staff.set", `business:${id}`, `user:${s.id} ${clean.join(",")}`); // RBAC-07
  return { ok: true, message: `Staff ${mobile} can now manage: ${clean.map((p) => PERM_LABEL[p]).join(", ")}.` } as Result;
}

export async function removeStaff(user: User, id: number, userId: number) {
  if (!(await ownerOf(user, id))) return NOT_FOUND;
  if (!(await db.businessStaff.deleteMany({ where: { businessId: id, userId } })).count) return NOT_FOUND;
  await audit(user.id, "staff.remove", `business:${id}`, `user:${userId}`);
  return { ok: true, message: "Staff member removed." } as Result;
}
