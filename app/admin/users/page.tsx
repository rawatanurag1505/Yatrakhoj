import { Briefcase, Prohibit, SealCheck } from "@phosphor-icons/react/dist/ssr";
import Section from "@/components/Section";
import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { assignRole, grantTeam } from "@/lib/roles";
import { otpOn } from "@/lib/auth";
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
  const err = await grantTeam(id, "isSales", isSales, String(fd.get("password") ?? ""));
  if (err) redirect(`/admin/users?msg=${encodeURIComponent(err)}`);
  await audit(admin.id, isSales ? "user.sales.grant" : "user.sales.revoke", `user:${id}`, why);
  revalidatePath("/admin/users");
}

// VER-10: verification reviewers see uploaded documents, so the role is granted with a reason and audited
async function setVerifier(fd: FormData) {
  "use server";
  const admin = await requireAdmin("super"), id = Number(fd.get("id")), on = fd.get("on") === "1", why = reason(fd);
  if (!why) return;
  const err = await grantTeam(id, "isVerifier", on, String(fd.get("password") ?? ""));
  if (err) redirect(`/admin/users?msg=${encodeURIComponent(err)}`);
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
  redirect(`/admin/users?msg=${encodeURIComponent("Admin role saved.")}`);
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

// one permission: what it allows, whether it is on, and the reason box that changes it (the reason goes to the audit log)
function Access({ icon, title, hint, on, verb, action, fields, danger, needsPassword }: {
  icon: React.ReactNode; title: string; hint: string; on: boolean; verb: string; action: (fd: FormData) => Promise<void>; fields: Record<string, number>; danger?: boolean; needsPassword?: boolean;
}) {
  return (
    <details className="group">
      <summary className="grid cursor-pointer list-none grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
        <span className={`grid size-9 place-items-center rounded-lg ${on ? (danger ? "bg-red-50 text-red-700" : "bg-pine-800 text-white") : "bg-gray-100 text-gray-500"}`}>{icon}</span>
        <span><span className="block font-semibold text-gray-900">{title}{on && <span className={`ml-2 text-xs font-medium ${danger ? "text-red-700" : "text-pine-700"}`}>On</span>}</span><span className="block text-xs text-gray-500">{hint}</span></span>
        <span className={`rounded-lg border px-3 py-1.5 text-sm font-semibold transition active:scale-[0.98] group-open:bg-gray-100 ${danger && !on ? "border-red-200 text-red-700 hover:bg-red-50" : "border-gray-200 text-pine-900 hover:bg-gray-50"}`}>{verb}</span>
      </summary>
      <form action={action} className="space-y-2 pb-4 sm:pl-12">
        {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <label className="label">Reason<input name="reason" required maxLength={300} className="input" /></label>
        {needsPassword && <label className="label">New password for them (their number was never confirmed)<input name="password" type="password" required minLength={10} autoComplete="new-password" className="input" /></label>}
        <button className={`btn h-10 w-full text-sm text-white ${danger && !on ? "bg-red-700 hover:bg-red-800" : "bg-pine-800 hover:bg-pine-900"}`}>{danger ? `Confirm ${verb.toLowerCase()}` : `${verb} ${title.toLowerCase()} access`}</button>
      </form>
    </details>
  );
}

export default async function Users({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; msg?: string }> }) {
  await requireAdmin("super");
  const sp = await searchParams, q = (sp.q ?? "").trim();
  const role = { owners: { businesses: { some: {} } }, sales: { isSales: true }, admins: { isAdmin: true }, blocked: { blocked: true } }[sp.role ?? ""];
  const [users, roles, blocklist] = await Promise.all([
    db.user.findMany({
      where: { ...role, ...(q && { OR: [{ mobile: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] }) },
      include: { adminRole: true, _count: { select: { businesses: true, reviews: true, sessions: true } } },
      orderBy: { createdAt: "desc" }, take: 100, // ponytail: first 100 only; add paging when needed
    }),
    db.adminRole.findMany({ orderBy: { name: "asc" } }),
    db.setting.findUnique({ where: { key: "enquiry_blocklist" } }),
  ]);
  const chip = (text: string, tone: string) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{text}</span>;
  return (
    <main className="space-y-6">
      <PageHeader title="Users" sub="Find someone by mobile or name, then open Manage to change what they can do.">
        <Drawer label="Enquiry blocklist">
          <form action={saveBlocklist} className="space-y-4">
            <label className="label">Numbers that may not send enquiries<textarea name="mobiles" rows={8} defaultValue={blocklist?.value} placeholder="10-digit numbers, one per line" className="input h-auto py-2 font-mono" /></label>
            <button className="btn-primary h-11 w-full">Save blocklist</button>
          </form>
        </Drawer>
      </PageHeader>
      {sp.msg && <p role="status" className="notice">{sp.msg}</p>}
      <form className="grid gap-2 sm:grid-cols-[1fr_14rem_auto]">
        <input name="q" defaultValue={q} aria-label="Mobile or name" placeholder="Mobile or name" className="input h-10" />
        <select name="role" defaultValue={sp.role ?? ""} aria-label="Show" className="input h-10">
          <option value="">Everyone</option><option value="owners">Business owners</option><option value="sales">Sales</option><option value="admins">Admins</option><option value="blocked">Blocked</option></select>
        <button className="btn-ghost h-10 px-5">Filter</button>
      </form>
      <Section title="People" count={users.length} empty="Nobody matches that. Try part of a mobile number or name, or show everyone.">
        {users.map((u) => {
          const who = u.name ?? u.mobile, type = u.isAdmin ? "Admin" : u.adminRole ? u.adminRole.name : u._count.businesses ? "Owner" : "Traveller";
          return (
            <div key={u.id} className="grid items-center gap-x-4 gap-y-2 py-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1.3fr)_7rem]">
              <div className="min-w-0"><p className="truncate font-semibold text-gray-900">{u.name ?? "No name yet"}</p><p className="font-mono text-gray-600">{u.mobile}</p></div>
              <div className="flex flex-wrap items-center gap-1.5">{type}
                {u.isSales && chip("sales", "bg-blue-50 text-blue-800")}{u.isVerifier && chip("verifier", "bg-pine-50 text-pine-800")}{u.blocked && chip("blocked", "bg-red-50 text-red-700")}{!u.mobileVerifiedAt && chip("number not proven", "bg-amber-50 text-amber-800")}</div>
              <p className="text-xs text-gray-500"><span className="font-mono">{u._count.businesses}</span> businesses · <span className="font-mono">{u._count.reviews}</span> reviews<span className="block">Joined {u.createdAt.toLocaleDateString("en-IN")}</span></p>
              <div className="md:justify-self-end">{u.isAdmin ? <span className="text-xs text-gray-500">Super admin</span> : (
                <Drawer label="Manage" title={who} ariaLabel={`Manage ${who}`}>
                  <div className="space-y-6">
                    <p className="font-mono text-gray-600">{u.mobile}{u.email && ` · ${u.email}`}</p>
                    <form action={setRole} className="space-y-3 border-t-2 border-pine-900 pt-3"><input type="hidden" name="id" value={u.id} />
                      <h3 className="font-bold text-pine-900">Admin role</h3>
                      <label className="label">Role<select name="role" defaultValue={u.adminRoleId ?? ""} className="input"><option value="">No admin role</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
                      <label className="label">Admin password (only if they have none)<input name="password" type="password" autoComplete="new-password" minLength={10} className="input" /></label>
                      <label className="label">Reason for the change<input name="reason" required maxLength={300} className="input" /></label>
                      <button className="btn-primary h-11 w-full">Set role</button></form>
                    <div className="border-t-2 border-pine-900 pt-3">
                      <h3 className="font-bold text-pine-900">Access</h3>
                      <div className="divide-y divide-gray-200">
                        <Access key={`sales-${u.isSales}`} icon={<Briefcase size={18} />} title="Sales" hint="Works the sales pipeline and prospects." on={u.isSales} verb={u.isSales ? "Remove" : "Grant"} needsPassword={!u.isSales && !u.mobileVerifiedAt && !otpOn()} action={setSales} fields={{ id: u.id, sales: u.isSales ? 0 : 1 }} />
                        <Access key={`verifier-${u.isVerifier}`} icon={<SealCheck size={18} />} title="Verifier" hint="Checks uploaded business documents." on={u.isVerifier} verb={u.isVerifier ? "Remove" : "Grant"} needsPassword={!u.isVerifier && !u.mobileVerifiedAt && !otpOn()} action={setVerifier} fields={{ id: u.id, on: u.isVerifier ? 0 : 1 }} />
                        <Access key={`blocked-${u.blocked}`} danger icon={<Prohibit size={18} />} title="Block" hint={u.blocked ? "Cannot log in." : "Signs them out everywhere and stops them logging in."} on={u.blocked} verb={u.blocked ? "Unblock" : "Block"} action={setBlocked} fields={{ id: u.id, blocked: u.blocked ? 0 : 1 }} />
                      </div>
                    </div>
                  </div>
                </Drawer>)}</div>
            </div>
          );
        })}
      </Section>
    </main>
  );
}
