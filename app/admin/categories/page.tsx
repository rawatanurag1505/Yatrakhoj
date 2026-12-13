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
        <label className="label">New category<input name="name" required maxLength={60} className="input" /></label>
        <label className="label">In Hindi (optional)<input name="nameHi" maxLength={60} className="input" /></label>
        <label className="label">Group<select name="group" className="input">{GROUPS.map((g) => <option key={g}>{g}</option>)}</select></label>
        <button className="btn-primary h-11 w-full">Add category</button>
        <p className="hint w-full">The group sets the listing form fields, price unit and review questions.</p>
      </form>
        </Drawer>
      </PageHeader>
      {msg && <p role="status" className="notice">{msg}</p>}
      <section className="border-t-2 border-pine-900 pt-3">
        <h2 className="font-bold text-pine-900">Listing categories <span className="font-mono text-sm text-gray-500">{list.length}</span></h2>
        <ul className="divide-y divide-gray-200 text-sm">{list.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-x-2"><b className="text-pine-900">{c.name}</b>{c.nameHi && <span className="text-gray-600">{c.nameHi}</span>}
                {!c.active && <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">Off</span>}</p>
              <p className="text-gray-600">{c.groupName} · <span className="font-mono text-xs">/{c.slug}</span> · {c._count.businesses} listing(s)</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Drawer label="Rename" ariaLabel={`Rename ${c.name}`} title={`Rename ${c.name}`}>
                <form action={rename} className="space-y-4"><input type="hidden" name="id" value={c.id} />
                  <label className="label">Name<input name="name" required maxLength={60} defaultValue={c.name} className="input" /></label>
                  <label className="label">In Hindi (optional)<input name="nameHi" maxLength={60} defaultValue={c.nameHi ?? ""} className="input" /></label>
                  <p className="hint">The page address stays /{c.slug}, so existing links keep working.</p>
                  <button className="btn-primary h-11 w-full">Save</button></form>
              </Drawer>
              <form action={toggle}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="active" value={c.active ? "0" : "1"} />
                <button className={`btn-ghost h-10 w-28 ${c.active ? "text-red-700" : ""}`}>{c.active ? "Switch off" : "Switch on"}</button></form>
            </div>
          </li>))}</ul>
      </section>
      <section className="border-t-2 border-pine-900 pt-3">
        <h2 className="font-bold text-pine-900">Amenities and choices</h2>
        <p className="text-sm text-gray-600">The tick boxes and drop-downs on the listing form.</p>
        <ul className="divide-y divide-gray-200 text-sm">{lists.map((l) => (
          <li key={l.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0"><p><b className="text-pine-900">{l.title}</b> <span className="font-mono text-xs text-gray-500">{l.options.length}</span></p>
              <p className="truncate text-gray-600">{l.options.join(", ")}</p></div>
            <Drawer label="Edit" ariaLabel={`Edit ${l.title}`} title={l.title}>
              <form action={options} className="space-y-4"><input type="hidden" name="list" value={l.id} />
                <label className="label">One per line<textarea name="options" rows={14} maxLength={2000} defaultValue={l.options.join("\n")} className="w-full px-3 py-2" /></label>
                <p className="hint">A listing keeps a removed choice until its owner next saves. Empty the box to restore the built-in list.</p>
                <button className="btn-primary h-11 w-full">Save</button></form>
            </Drawer>
          </li>))}</ul>
      </section>
    </main>
  );
}
