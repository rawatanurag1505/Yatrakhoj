import { randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Prisma, User } from "@prisma/client";
import { db } from "./db";
import { digest } from "./auth";

const COOKIE = "yk_session", DAYS = 30;

// A session is the same row whether it travels as the browser cookie or as an app's "Authorization: Bearer" token
export async function newSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + DAYS * 86400_000);
  await db.session.create({ data: { id: digest(token), userId, expiresAt: expires } });
  return { token, expires };
}

export async function createSession(userId: number) {
  const { token, expires } = await newSession(userId);
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires });
}

export async function userFromToken(token: string): Promise<User | null> {
  const s = await db.session.findUnique({ where: { id: digest(token) }, include: { user: true } });
  // ADM-05: a blocked user is treated as signed out everywhere, by every page and action
  return s && s.expiresAt > new Date() && !s.user.blocked ? s.user : null;
}

// An explicit bearer header wins over the cookie. Only the cookie is ambient, so cross-site requests can only ever use the cookie.
const sessionToken = async () => {
  const h = (await headers()).get("authorization");
  return h?.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() : (await cookies()).get(COOKIE)?.value;
};
export const currentUser = cache(async (): Promise<User | null> => {
  const token = await sessionToken();
  return token ? userFromToken(token) : null;
});

export async function requireUser(next: string) {
  const u = await currentUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(next)}`);
  return u;
}

export async function endSession(allDevices: boolean) {
  const jar = await cookies();
  const token = await sessionToken();
  if (token) {
    const s = await db.session.findUnique({ where: { id: digest(token) } });
    if (s) await db.session.deleteMany({ where: allDevices ? { userId: s.userId } : { id: s.id } });
  }
  jar.delete(COOKIE);
}

// RBAC-04/06: the one place business data is scoped. Every business-side query must use it.
//   no perm   -> owner (or admin) only: staff management, anything billing-related
//   a perm    -> owner, admin, or staff granted that permission
//   "any"     -> owner, admin, or any staff member (e.g. opening the dashboard at all)
export const PERMS = ["enquiries", "photos", "reviews"] as const;
export type Perm = (typeof PERMS)[number];
export const ownBusinesses = (u: User, perm?: Perm | "any"): Prisma.BusinessWhereInput =>
  u.isAdmin ? {} : !perm ? { ownerId: u.id }
    : { OR: [{ ownerId: u.id }, { staff: { some: { userId: u.id, ...(perm !== "any" && { perms: { contains: perm } }) } } }] };

// What this user may do on one business; used to show or hide dashboard sections (the server actions re-check via ownBusinesses)
export async function permsFor(u: User, b: { id: number; ownerId: number | null }): Promise<Set<Perm | "staff">> {
  if (u.isAdmin || b.ownerId === u.id) return new Set([...PERMS, "staff"]);
  const s = await db.businessStaff.findUnique({ where: { businessId_userId: { businessId: b.id, userId: u.id } } });
  return new Set((s?.perms.split(",") ?? []) as Perm[]);
}

// Only same-site relative paths, so ?next= can't be used as an open redirect
export const safeNext = (n: unknown) => (typeof n === "string" && /^\/(?!\/)/.test(n) && !n.includes("\\") ? n : "/");

// The anonymous visitor behind an analytics event: a 30-day yk_sid cookie, plus who to exclude (Section 14)
export async function visitor(req: Request) {
  const jar = await cookies();
  let sid = jar.get("yk_sid")?.value;
  if (!sid || !/^[\w-]{16,40}$/.test(sid)) {
    sid = randomBytes(16).toString("base64url");
    jar.set("yk_sid", sid, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 86400 });
  }
  const user = await currentUser();
  const teamOf = new Set(user ? (await db.business.findMany({ where: { OR: [{ ownerId: user.id }, { staff: { some: { userId: user.id } } }] }, select: { id: true } })).map((b) => b.id) : []);
  return { jar, sid, ua: req.headers.get("user-agent") ?? "", userId: user?.id ?? null, isAdmin: !!user?.isAdmin, teamOf };
}
