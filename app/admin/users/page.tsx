import { revalidatePath } from "next/cache";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import Act from "../Act";
export const dynamic = "force-dynamic";

// ADM-05: blocking ends every session at once; currentUser() also refuses blocked users, so nothing else needs a check
async function setBlocked(fd: FormData) {
  "use server";
  const admin = await requireAdmin(), id = Number(fd.get("id")), blocked = fd.get("blocked") === "1", why = reason(fd);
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
  const admin = await requireAdmin(), id = Number(fd.get("id")), isSales = fd.get("sales") === "1", why = reason(fd);
  if (!why) return;
  await db.user.update({ where: { id }, data: { isSales } });
  await audit(admin.id, isSales ? "user.sales.grant" : "user.sales.revoke", `user:${id}`, why);
  revalidatePath("/admin/users");
}

// VER-10: verification reviewers see uploaded documents, so the role is granted with a reason and audited
async function setVerifier(fd: FormData) {
  "use server";
  const admin = await requireAdmin(), id = Number(fd.get("id")), on = fd.get("on") === "1", why = reason(fd);
  if (!why) return;
  await db.user.update({ where: { id }, data: { isVerifier: on } });
  await audit(admin.id, on ? "user.verifier.grant" : "user.verifier.revoke", `user:${id}`, why);
  revalidatePath("/admin/users");
}

export default async function Users({ searchParams }: { searchParams: Promise<{ q?: string; role?: string }> }) {
  await requireAdmin();
  const sp = await searchParams, q = (sp.q ?? "").trim();
  const role = { owners: { businesses: { some: {} } }, sales: { isSales: true }, admins: { isAdmin: true }, blocked: { blocked: true } }[sp.role ?? ""];
  const users = await db.user.findMany({
    where: { ...role, ...(q && { OR: [{ mobile: { contains: q } }, { name: { contains: q } }] }) },
    include: { _count: { select: { businesses: true, reviews: true, sessions: true } } },
    orderBy: { createdAt: "desc" }, take: 100, // ponytail: first 100 only; add paging when needed
  });
  const i = "h-9 px-3 text-sm";
  return (
    <main className="space-y-3">
      <h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.03em]">Users</h1>
      <form className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="Mobile or name" className={`${i} flex-1`} />
        <select name="role" defaultValue={sp.role ?? ""} className={i}>
          <option value="">Everyone</option><option value="owners">Business owners</option><option value="sales">Sales</option><option value="admins">Admins</option><option value="blocked">Blocked</option></select>
        <button className="btn h-9 bg-gray-900 px-4 text-white">Filter</button>
      </form>
      <table className="w-full text-sm">
        <thead><tr className="border-b text-left text-gray-600"><th className="py-2">Mobile</th><th>Name</th><th>Role</th><th>Businesses</th><th>Reviews</th><th>Joined</th><th /></tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} className="border-b align-middle">
              <td className="py-2 tabular-nums">{u.mobile}</td><td>{u.name ?? "—"}</td>
              <td>{u.isAdmin ? "Admin" : u._count.businesses ? "Owner" : "Traveller"}{u.isSales && <span className="ml-1 rounded bg-blue-100 px-1 text-blue-700">sales</span>}{u.isVerifier && <span className="ml-1 rounded bg-pine-50 px-1 text-pine-700">verifier</span>}{u.blocked && <span className="ml-1 rounded bg-red-100 px-1 text-red-700">blocked</span>}</td>
              <td className="tabular-nums">{u._count.businesses}</td><td className="tabular-nums">{u._count.reviews}</td>
              <td>{u.createdAt.toLocaleDateString("en-IN")}</td>
              <td className="space-y-1 py-1">{!u.isAdmin && (u.isSales
                ? <Act action={setSales} fields={{ id: u.id, sales: 0 }} ask="Reason to remove sales" className="bg-gray-600">Remove sales</Act>
                : <Act action={setSales} fields={{ id: u.id, sales: 1 }} ask="Reason to make sales" className="bg-blue-700">Make sales</Act>)}
                {!u.isAdmin && (u.isVerifier
                ? <Act action={setVerifier} fields={{ id: u.id, on: 0 }} ask="Reason to remove verifier" className="bg-gray-600">Remove verifier</Act>
                : <Act action={setVerifier} fields={{ id: u.id, on: 1 }} ask="Reason to make verifier" className="bg-pine-700">Make verifier</Act>)}
                {!u.isAdmin && (u.blocked
                ? <Act action={setBlocked} fields={{ id: u.id, blocked: 0 }} ask="Reason to unblock" className="bg-green-700">Unblock</Act>
                : <Act action={setBlocked} fields={{ id: u.id, blocked: 1 }} ask="Reason to block" className="bg-red-600">Block</Act>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
