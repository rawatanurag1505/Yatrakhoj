import { Plus } from "@phosphor-icons/react/dist/ssr";
import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import { redirect } from "next/navigation";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { AREAS, areasFromForm, roleAreas, SCOPABLE } from "@/lib/roles";
import Act from "../Act";
export const dynamic = "force-dynamic";

// RBAC-02: super admins only. Roles list admin areas; people are given a role on the Users page.
const back = (msg: string): never => redirect(`/admin/roles?msg=${encodeURIComponent(msg)}`);
const form = (fd: FormData) => {
  const destinations = [...new Set(fd.getAll("dest").map(Number).filter((n) => Number.isInteger(n) && n > 0))].join(",");
  let areas = areasFromForm(fd.getAll("area").map(String));
  if (destinations) areas = roleAreas(areas).filter((a) => SCOPABLE.includes(a)).join(",");
  return { name: String(fd.get("name") ?? "").trim().slice(0, 40), areas, destinations };
};

async function create(fd: FormData) {
  "use server";
  const admin = await requireAdmin("super"), { name, areas, destinations } = form(fd);
  if (!name || !areas) back("Give the role a name and tick at least one area (a role limited to destinations can only hold Approvals and Businesses).");
  if (await db.adminRole.findUnique({ where: { name } })) back(`There is already a role called ${name}.`);
  const r = await db.adminRole.create({ data: { name, areas, destinations } });
  await audit(admin.id, "role.create", `role:${r.id}`, `${name}: ${areas}`);
  back(`Role ${name} created.`);
}

async function update(fd: FormData) {
  "use server";
  const admin = await requireAdmin("super"), id = Number(fd.get("id")), { name, areas, destinations } = form(fd);
  if (!name || !areas) back("A role needs a name and at least one area.");
  const clash = await db.adminRole.findUnique({ where: { name } });
  if (clash && clash.id !== id) back(`There is already a role called ${name}.`);
  await db.adminRole.update({ where: { id }, data: { name, areas, destinations } });
  await audit(admin.id, "role.update", `role:${id}`, `${name}: ${areas}`);
  back("Saved.");
}

// people holding it simply lose the role (onDelete: SetNull)
async function remove(fd: FormData) {
  "use server";
  const admin = await requireAdmin("super"), id = Number(fd.get("id")), why = reason(fd);
  if (!why) return;
  const r = await db.adminRole.delete({ where: { id } });
  await audit(admin.id, "role.delete", `role:${id}`, `${r.name} · ${why}`);
  back(`${r.name} deleted.`);
}

const Boxes = ({ on }: { on: string[] }) => (
  <div className="flex flex-wrap gap-2">{AREAS.map(([k, label]) => (
    <label key={k} className="chip h-9 cursor-pointer gap-1.5 has-[:checked]:border-pine-700 has-[:checked]:bg-pine-50"><input type="checkbox" name="area" value={k} defaultChecked={on.includes(k)} />{label}</label>))}</div>
);

const Places = ({ list, on }: { list: { id: number; name: string }[]; on: string[] }) => (
  <fieldset className="space-y-1"><legend className="text-xs font-bold text-gray-500">Only these destinations (none ticked = all; limits the role to Approvals and Businesses)</legend>
    <div className="flex flex-wrap gap-2">{list.map((d) => (
      <label key={d.id} className="chip h-9 cursor-pointer gap-1.5 has-[:checked]:border-pine-700 has-[:checked]:bg-pine-50"><input type="checkbox" name="dest" value={d.id} defaultChecked={on.includes(String(d.id))} />{d.name}</label>))}</div></fieldset>
);

export default async function Roles({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin("super");
  const { msg } = await searchParams, roles = await db.adminRole.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { users: true } } } });
  const places = await db.destination.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  return (
    <main className="space-y-6">
      <PageHeader title="Admin roles" sub={<>A role opens only the admin areas you tick. Users, roles, the audit log and verification stay with super admins. Give someone a role from the Users page.</>}>
        <Drawer label="Create role" title="New role" primary icon={<Plus size={16} />}>
          <form action={create} className="space-y-4">
        <label className="label">New role<input name="name" required maxLength={40} placeholder="Content editor" className="input h-9 w-64" /></label>
        <Boxes on={[]} /><Places list={places} on={[]} /><button className="btn-primary h-9 px-4">Create role</button>
      </form>
        </Drawer>
      </PageHeader>
      {msg && <p role="status" className="notice">{msg}</p>}
      <ul className="space-y-3">{roles.map((r) => (
        <li key={r.id} className="space-y-3 rounded-[1.25rem] border border-gray-200/80 bg-white p-4 text-sm">
          <form action={update} className="space-y-3"><input type="hidden" name="id" value={r.id} />
            <div className="flex flex-wrap items-center gap-2"><input name="name" required maxLength={40} defaultValue={r.name} aria-label="Role name" className="input h-9 w-64" /><span className="text-xs text-gray-500">{r._count.users} person(s)</span></div>
            <Boxes on={roleAreas(r.areas)} /><Places list={places} on={r.destinations.split(",")} /><button className="btn h-9 bg-gray-700 px-4 text-white">Save</button></form>
          <Act action={remove} fields={{ id: r.id }} ask="Reason to delete" className="bg-red-700">Delete role</Act>
        </li>))}</ul>
    </main>
  );
}
