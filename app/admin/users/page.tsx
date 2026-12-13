import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { assignRole } from "@/lib/roles";
import Act from "../Act";
export const dynamic = "force-dynamic";

// ADM-05: blocking ends every session at once; currentUser() also refuses blocked users, so nothing else needs a check
async function setBlocked(fd: FormData) {
  "use server";
  const admin = await requireAdmin("super"), id = Number(fd.get("id")), blocked = fd.get("blocked") === "1", why = reason(fd);
  const target = await db.user.findUnique({ where: { id } });
  // admins can't be blocked from here, so nobody can lock the team (or themselves) out
  if (!target || target.isAdmin || !why) return;
  await db.$transaction([
    db.user.update({ where: { id }, data: { blocked } }),
    ...(blocked ? [db.session.deleteMany({ where: { userId: id } })] : []),
  ]);
  await audit(admin.id, blocked ? "user.block" : "user.unblock", `user:${id}`, why);
  revalidatePath("/admin/users");
}

// RBAC-05: sales executive role, granted or removed with a reason
async function setSales(fd: FormData) {
  "use server";
  const admin = await requireAdmin("super"), id = Number(fd.get("id")), isSales = fd.get("sales") === "1", why = reason(fd);
  if (!why) return;
  await db.user.update({ where: { id }, data: { isSales } });
  await audit(admin.id, isSales ? "user.sales.grant" : "user.sales.revoke", `user:${id}`, why);
  revalidatePath("/admin/users");
}

// VER-10: verification reviewers see uploaded documents, so the role is granted with a reason and audited
async function setVerifier(fd: FormData) {
  "use server";
  const admin = await requireAdmin("super"), id = Number(fd.get("id")), on = fd.get("on") === "1", why = reason(fd);
  if (!why) return;
  await db.user.update({ where: { id }, data: { isVerifier: on } });
  await audit(admin.id, on ? "user.verifier.grant" : "user.verifier.revoke", `user:${id}`, why);
  revalidatePath("/admin/users");
}

// RBAC-02: give someone a custom admin role (or take it away). The password is their admin sign-in second factor.
async function setRole(fd: FormData) {
  "use server";
  const admin = await requireAdmin("super"), id = Number(fd.get("id")), roleId = Number(fd.get("role")) || null, why = reason(fd);
  if (!why) return;
  const err = await assignRole(id, roleId, String(fd.get("password") ?? ""));
  if (err) redirect(`/admin/users?msg=${encodeURIComponent(err)}`);
  await audit(admin.id, roleId ? "user.role.grant" : "user.role.revoke", `user:${id}`, `${roleId ? `role:${roleId} · ` : ""}${why}`);
  revalidatePath("/admin/users");
}

// ENQ-08: numbers that may not send enquiries, one per line
async function saveBlocklist(fd: FormData) {
  "use server";
  const admin = await requireAdmin("super");
  const value = [...new Set(String(fd.get("mobiles") ?? "").split(/[\s,]+/).map((m) => m.replace(/\D/g, "").slice(-10)).filter((m) => m.length === 10))].slice(0, 500).join("\n");
  await db.setting.upsert({ where: { key: "enquiry_blocklist" }, create: { key: "enquiry_blocklist", value }, update: { value } });
  await audit(admin.id, "enquiry.blocklist", "setting:enquiry_blocklist", `${value ? value.split("\n").length : 0} number(s)`);
  revalidatePath("/admin/users");
}

export default async function Users({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; msg?: string }> }) {
  await requireAdmin("super");
  const sp = await searchParams, q = (sp.q ?? "").trim();
  const role = { owners: { businesses: { some: {} } }, sales: { isSales: true }, admins: { isAdmin: true }, blocked: { blocked: true } }[sp.role ?? ""];
  const users = await db.user.findMany({
    where: { ...role, ...(q && { OR: [{ mobile: { contains: q } }, { name: { contains: q } }] }) },
    include: { adminRole: true, _count: { select: { businesses: true, reviews: true, sessions: true } } },
    orderBy: { createdAt: "desc" }, take: 100, // ponytail: first 100 only; add paging when needed
  });
  const roles = await db.adminRole.findMany({ orderBy: { name: "asc" } }), i = "h-9 px-3 text-sm";
  return (
    <main className="space-y-3">
      <h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.03em]">Users</h1>
      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} aria-label="Mobile or name" placeholder="Mobile or name" className={`${i} flex-1`} />
        <select name="role" defaultValue={sp.role ?? ""} aria-label="Show" className={i}>
          <option value="">Everyone</option><option value="owners">Business owners</option><option value="sales">Sales</option><option value="admins">Admins</option><option value="blocked">Blocked</option></select>
        <button className="btn h-9 bg-gray-900 px-4 text-white">Filter</button>
      </form>
      <div className="relative overflow-x-auto"><table className="w-full text-sm [&_td]:pr-3 [&_th]:pr-3">
        <thead><tr className="border-b text-left text-gray-600"><th className="py-2">Mobile</th><th>Name</th><th>Role</th><th>Businesses</th><th>Reviews</th><th>Joined</th><th /></tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} className="border-b align-middle">
              <td className="py-2 tabular-nums">{u.mobile}</td><td>{u.name ?? "—"}</td>
              <td>{u.isAdmin ? "Admin" : u.adminRole ? u.adminRole.name : u._count.businesses ? "Owner" : "Traveller"}{u.isSales && <span className="ml-1 rounded bg-blue-100 px-1 text-blue-700">sales</span>}{u.isVerifier && <span className="ml-1 rounded bg-pine-50 px-1 text-pine-700">verifier</span>}{u.blocked && <span className="ml-1 rounded bg-red-100 px-1 text-red-700">blocked</span>}</td>
              <td className="tabular-nums">{u._count.businesses}</td><td className="tabular-nums">{u._count.reviews}</td>
              <td>{u.createdAt.toLocaleDateString("en-IN")}</td>
              <td className="py-1">{!u.isAdmin && (<details><summary className="w-fit cursor-pointer py-1 font-semibold text-pine-800">Manage<span className="sr-only"> {u.name ?? u.mobile}</span></summary><div className="mt-1 space-y-1">
                <form action={setRole} className="flex flex-wrap gap-1"><input type="hidden" name="id" value={u.id} />
                  <select name="role" defaultValue={u.adminRoleId ?? ""} aria-label="Admin role" className="h-9 px-2 text-sm"><option value="">No admin role</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
                  <input name="password" type="password" aria-label="Admin password, if new" autoComplete="new-password" minLength={10} placeholder="Admin password (if new)" className="h-9 w-44 px-3 text-sm" />
                  <input name="reason" required maxLength={300} aria-label="Reason for role change" placeholder="Reason" className="h-9 w-32 px-3 text-sm" /><button className="btn h-9 bg-pine-800 px-3 text-white">Set role</button></form>
                {(u.isSales
                ? <Act action={setSales} fields={{ id: u.id, sales: 0 }} ask="Reason to remove sales" className="bg-gray-600">Remove sales</Act>
                : <Act action={setSales} fields={{ id: u.id, sales: 1 }} ask="Reason to make sales" className="bg-blue-700">Make sales</Act>)}
                {(u.isVerifier
                ? <Act action={setVerifier} fields={{ id: u.id, on: 0 }} ask="Reason to remove verifier" className="bg-gray-600">Remove verifier</Act>
                : <Act action={setVerifier} fields={{ id: u.id, on: 1 }} ask="Reason to make verifier" className="bg-pine-700">Make verifier</Act>)}
                {(u.blocked
                ? <Act action={setBlocked} fields={{ id: u.id, blocked: 0 }} ask="Reason to unblock" className="bg-green-700">Unblock</Act>
                : <Act action={setBlocked} fields={{ id: u.id, blocked: 1 }} ask="Reason to block" className="bg-red-600">Block</Act>)}</div></details>)}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <details className="rounded-2xl border border-gray-200/80 bg-white p-4 text-sm"><summary className="cursor-pointer font-bold">Enquiry blocklist</summary>
        <form action={saveBlocklist} className="mt-2 space-y-2">
          <textarea name="mobiles" rows={4} defaultValue={(await db.setting.findUnique({ where: { key: "enquiry_blocklist" } }))?.value} aria-label="Blocked mobile numbers" placeholder="10-digit numbers, one per line" className="input h-auto w-full py-2 font-mono" />
          <button className="btn h-9 bg-gray-800 px-4 text-white">Save</button></form></details>
    </main>
  );
}
