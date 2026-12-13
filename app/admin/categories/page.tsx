import { Plus } from "@phosphor-icons/react/dist/ssr";
import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import { redirect } from "next/navigation";
import { audit, requireAdmin } from "@/lib/admin";
import { attrFields } from "@/lib/attributes";
import { choices, saveChoices } from "@/lib/choices";
import { db } from "@/lib/db";
import { slugify } from "@/lib/places";
export const dynamic = "force-dynamic";

// BIZ-03: a category's group decides its form fields, price unit and review aspects, so new categories pick from the existing groups.
const GROUPS = ["Stay", "Transport", "Travel", "Food"];
const back = (msg: string): never => redirect(`/admin/categories?msg=${encodeURIComponent(msg)}`);
const t = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);

async function add(fd: FormData) {
  "use server";
  const admin = await requireAdmin("categories"), name = t(fd, "name", 60), slug = slugify(name), groupName = t(fd, "group", 20);
  if (!slug || !GROUPS.includes(groupName)) back("Give the category a name and choose a group.");
  if (await db.category.findUnique({ where: { slug } })) back(`There is already a category called ${name}.`);
  const c = await db.category.create({ data: { name, slug, groupName, nameHi: t(fd, "nameHi", 60) || null } });
  await audit(admin.id, "category.create", `category:${c.id}`, `${name} · ${groupName}`);
  back(`${name} added.`);
}

// The slug stays, so existing links keep working
async function rename(fd: FormData) {
  "use server";
  const admin = await requireAdmin("categories"), id = Number(fd.get("id")), name = t(fd, "name", 60);
  if (!name) back("A category needs a name.");
  await db.category.update({ where: { id }, data: { name, nameHi: t(fd, "nameHi", 60) || null } });
  await audit(admin.id, "category.rename", `category:${id}`, name);
  back("Saved.");
}

async function toggle(fd: FormData) {
  "use server";
  const admin = await requireAdmin("categories"), id = Number(fd.get("id")), active = fd.get("active") === "1";
  const c = await db.category.update({ where: { id }, data: { active } });
  await audit(admin.id, active ? "category.enable" : "category.disable", `category:${id}`, c.name);
  back(`${c.name} ${active ? "is on again" : "is switched off"}.`);
}

async function options(fd: FormData) {
  "use server";
  const admin = await requireAdmin("categories"), id = t(fd, "list", 40);
  if (!(await saveChoices(id, String(fd.get("options") ?? "").slice(0, 2000)))) back("That list doesn't exist.");
  await audit(admin.id, "category.options", `options:${id}`);
  back("Choices saved.");
}

export default async function Categories({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin("categories");
  const custom = await choices(), lists = GROUPS.flatMap((g) => attrFields(g, custom).flatMap((f) => (f.kind === "multi" || f.kind === "one" ? [{ id: `${g}.${f.key}`, title: `${g}: ${f.label}`, options: f.options }] : [])));
  const { msg } = await searchParams, list = await db.category.findMany({ orderBy: [{ groupName: "asc" }, { name: "asc" }], include: { _count: { select: { businesses: true } } } });
  return (
    <main className="space-y-6">
      <PageHeader title="Categories" sub={<>Switching a category off hides it from menus, filters and the registration form. Listings already in it stay live.</>}>
        <Drawer label="Add category" primary icon={<Plus size={16} />}>
          <form action={add} className="space-y-4">
        <label className="label">New category<input name="name" required maxLength={60} className="input h-9" /></label>
        <label className="label">In Hindi (optional)<input name="nameHi" maxLength={60} className="input h-9" /></label>
        <label className="label">Group<select name="group" className="input h-9">{GROUPS.map((g) => <option key={g}>{g}</option>)}</select></label>
        <button className="btn-primary h-9 px-4">Add category</button>
        <p className="hint w-full">The group sets the listing form fields, price unit and review questions.</p>
      </form>
        </Drawer>
      </PageHeader>
      {msg && <p role="status" className="notice">{msg}</p>}
      <ul className="divide-y divide-gray-200 rounded-[1.25rem] border border-gray-200/80 bg-white text-sm">{list.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center gap-3 p-4">
          <form action={rename} className="flex flex-1 flex-wrap items-center gap-2"><input type="hidden" name="id" value={c.id} />
            <input name="name" required maxLength={60} defaultValue={c.name} aria-label="Name" className="input h-9 w-48" />
            <input name="nameHi" maxLength={60} defaultValue={c.nameHi ?? ""} placeholder="Hindi" aria-label="Name in Hindi" className="input h-9 w-40" />
            <button className="btn h-9 bg-gray-700 px-3 text-white">Save</button>
            <span className="text-xs text-gray-500">{c.groupName} · /{c.slug} · {c._count.businesses} listing(s){!c.active && <b className="ml-2 text-red-700">off</b>}</span></form>
          <form action={toggle}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="active" value={c.active ? "0" : "1"} />
            <button className={`btn h-9 px-3 text-white ${c.active ? "bg-red-700" : "bg-green-600"}`}>{c.active ? "Switch off" : "Switch on"}</button></form>
        </li>))}</ul>
      <section className="space-y-2"><h2 className="text-lg font-bold">Amenities and choices</h2>
        <p className="text-sm text-gray-600">One per line. A listing keeps a removed choice until its owner next saves. Empty the box to restore the built-in list.</p>
        <div className="grid gap-3 md:grid-cols-2">{lists.map((l) => (
          <details key={l.id} className="rounded-2xl border border-gray-200/80 bg-white p-4 text-sm"><summary className="cursor-pointer font-bold">{l.title} ({l.options.length})</summary>
            <form action={options} className="mt-2 space-y-2"><input type="hidden" name="list" value={l.id} />
              <textarea name="options" rows={8} maxLength={2000} defaultValue={l.options.join("\n")} aria-label={l.title} className="input h-auto w-full py-2" />
              <button className="btn h-9 bg-gray-700 px-3 text-white">Save</button></form></details>))}</div>
      </section>
    </main>
  );
}
