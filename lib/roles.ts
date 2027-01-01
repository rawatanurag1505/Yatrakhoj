// RBAC-02: custom admin roles. A super admin (User.isAdmin) can open everything; a role holder only the areas their role lists.
// Users, roles, the audit log and verification stay super-admin only ("super"), so nobody can widen their own access.
import type { AdminRole, User } from "@prisma/client";
import { hashPassword, otpOn } from "./auth";
import { db } from "./db";

export const AREAS = [
  ["dashboard", "Overview", "/admin"], ["approvals", "Approvals", "/admin/approvals"], ["businesses", "Businesses", "/admin/businesses"], ["destinations", "Destinations", "/admin/destinations"],
  ["categories", "Categories", "/admin/categories"], ["payments", "Payments", "/admin/payments"], ["coupons", "Coupons", "/admin/coupons"], ["referrals", "Referrals", "/admin/referrals"],
  ["placements", "Placements", "/admin/placements"], ["templates", "Templates", "/admin/templates"], ["broadcast", "Broadcast", "/admin/broadcast"], ["posts", "Posts", "/admin/posts"], ["pages", "Pages", "/admin/pages"],
  ["alerts", "Alerts", "/admin/alerts"], ["benchmarks", "Benchmarks", "/admin/benchmarks"], ["ranking", "Ranking", "/admin/ranking"], ["analytics", "Analytics", "/admin/analytics"], ["messages", "Messages", "/admin/messages"], ["seo", "Redirects", "/admin/redirects"],
] as const;
export type Area = (typeof AREAS)[number][0];
export type Need = Area | "super" | "any";
type Who = Pick<User, "isAdmin"> & { adminRole?: (Pick<AdminRole, "areas"> & { destinations?: string }) | null };

// RBAC-03: a role can be limited to some destinations. Only the areas that are filtered by destination may be in such a role.
export const SCOPABLE: Area[] = ["approvals", "businesses"];
// null = every destination
export const scopeOf = (u: Who): number[] | null => (u.isAdmin || !u.adminRole?.destinations ? null : u.adminRole.destinations.split(",").map(Number));

export const roleAreas = (csv: string): Area[] => csv.split(",").filter((a): a is Area => AREAS.some(([k]) => k === a));
export const areasOf = (u: Who): Area[] | "all" => (u.isAdmin ? "all" : u.adminRole ? roleAreas(u.adminRole.areas) : []);
export function canAccess(u: Who, need: Need): boolean {
  const a = areasOf(u);
  if (a === "all") return true;
  return need === "any" ? a.length > 0 : need !== "super" && a.includes(need);
}
// The first page a role holder may open, for landing on /admin without the Overview
export const landing = (u: Who) => { const a = areasOf(u); return a === "all" ? "/admin" : AREAS.find(([k]) => a.includes(k))?.[2] ?? null; };

export const areasFromForm = (all: string[]) => [...new Set(roleAreas(all.join(",")))].join(",");

// Sales and verifier access. With codes off, whoever typed an unproven number at sign-up holds its password, so a grant
// replaces that password, and every grant ends the sessions already open.
export async function grantTeam(userId: number, field: "isSales" | "isVerifier", on: boolean, password = ""): Promise<string | null> {
  const u = await db.user.findUnique({ where: { id: userId } });
  if (!u) return "Unknown user.";
  const reset = on && !u.mobileVerifiedAt && !otpOn();
  if (reset && password.length < 10) return "This number was never confirmed. Check the account is really theirs, then set a new password of at least 10 characters for them.";
  await db.user.update({ where: { id: userId }, data: { [field]: on, ...(reset && { passwordHash: hashPassword(password) }) } });
  if (on) await db.session.deleteMany({ where: { userId } });
  return null;
}

// Gives a user (never a super admin) a role, or takes it away with roleId null. The staff member signs in with OTP plus a password
// (like admins), so assigning needs a password of at least 10 characters unless they already have one.
export async function assignRole(userId: number, roleId: number | null, password: string): Promise<string | null> {
  const u = await db.user.findUnique({ where: { id: userId } });
  if (!u || u.isAdmin) return "That account can't be given a role.";
  if (roleId === null) { await db.user.update({ where: { id: userId }, data: { adminRoleId: null, passwordHash: null } }); return null; } // someone else chose that password
  if (!(await db.adminRole.findUnique({ where: { id: roleId } }))) return "Unknown role.";
  if (!(u.adminRoleId && u.passwordHash) && password.length < 10) return "Set a password of at least 10 characters for this person's admin sign-in.";
  await db.user.update({ where: { id: userId }, data: { adminRoleId: roleId, ...(password && { passwordHash: hashPassword(password) }) } });
  await db.session.deleteMany({ where: { userId } }); // a new grant starts from a fresh sign-in
  return null;
}
