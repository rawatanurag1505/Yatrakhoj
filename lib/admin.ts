import { notFound, redirect } from "next/navigation";
import { db } from "./db";
import { currentUser } from "./session";

// Every admin page AND server action calls this; the admin layout alone doesn't protect actions
export async function requireAdmin() {
  const u = await currentUser();
  if (!u) redirect("/login?admin=1&next=/admin");
  if (!u.isAdmin) notFound();
  return u;
}

export const audit = (actorId: number, action: string, target: string, detail?: string) =>
  db.auditLog.create({ data: { actorId, action, target, detail: detail || null } });

// Sensitive admin changes need a reason (PAY-13, VER-11); returns "" when missing so callers can refuse
export const reason = (fd: FormData) => String(fd.get("reason") ?? "").trim().slice(0, 300);

// VER-10: document reviewers (and admins). Granting or ending the badge itself stays requireAdmin.
export async function requireVerifier(next = "/verify") {
  const u = await currentUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!u.isVerifier && !u.isAdmin) notFound();
  return u;
}

// RBAC-05: sales executives (and admins) only
export async function requireSales(next = "/sales") {
  const u = await currentUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!u.isSales && !u.isAdmin) notFound();
  return u;
}
