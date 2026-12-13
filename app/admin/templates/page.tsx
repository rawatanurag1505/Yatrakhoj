import { Plus } from "@phosphor-icons/react/dist/ssr";
import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { istDay } from "@/lib/ist";
import Act from "../Act";
export const dynamic = "force-dynamic";

const day = (d: Date | null) => (d ? istDay(d) : "");
const date = (v: FormDataEntryValue | null, end = false) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? new Date(`${v}T${end ? "23:59:59.999" : "00:00:00"}+05:30`) : null);

// PROMO-03: create or edit (same form), duplicate, enable/disable, schedule
async function save(fd: FormData) {
  "use server";
  const admin = await requireAdmin("templates"), id = Number(fd.get("id")) || 0, s = (k: string) => String(fd.get(k) ?? "").trim();
  const data = {
    name: s("name").slice(0, 60), eyebrow: s("eyebrow").toUpperCase().slice(0, 30), headline: s("headline").slice(0, 60), category: s("category") || null,
    accent: /^#[0-9a-f]{6}$/i.test(s("accent")) ? s("accent") : "#1f4e46", minPlan: s("minPlan") === "premium" ? "premium" : "business",
    startsAt: date(fd.get("startsAt")), endsAt: date(fd.get("endsAt"), true),
  };
  if (!data.name || !data.eyebrow || data.headline.length < 3) return;
  const t = id ? await db.template.update({ where: { id }, data }) : await db.template.create({ data });
  await audit(admin.id, id ? "template.edit" : "template.create", `template:${t.id}`, t.name);
  revalidatePath("/admin/templates");
}
async function duplicate(fd: FormData) {
  "use server";
  const admin = await requireAdmin("templates"), t = await db.template.findUnique({ where: { id: Number(fd.get("id")) } });
  if (!t) return;
  const { id: _, createdAt: __, ...rest } = t; // eslint-disable-line @typescript-eslint/no-unused-vars
  const n = await db.template.create({ data: { ...rest, name: `${t.name} (copy)`.slice(0, 60), enabled: false } });
  await audit(admin.id, "template.duplicate", `template:${n.id}`, `from ${t.id}`);
  revalidatePath("/admin/templates");
}
async function toggle(fd: FormData) {
  "use server";
  const admin = await requireAdmin("templates"), t = await db.template.findUnique({ where: { id: Number(fd.get("id")) } });
  if (!t) return;
  await db.template.update({ where: { id: t.id }, data: { enabled: !t.enabled } });
  await audit(admin.id, t.enabled ? "template.disable" : "template.enable", `template:${t.id}`);
  revalidatePath("/admin/templates");
}
// PROMO-11: take down a creative; its images stop rendering and its link stops tracking. Owners can't undo it.
async function takeDown(fd: FormData) {
  "use server";
  const admin = await requireAdmin("templates"), id = Number(fd.get("id")), why = reason(fd);
  if (!why) return;
  await db.campaign.updateMany({ where: { id, templateId: { not: null } }, data: { status: "removed" } });
  await audit(admin.id, "creative.takedown", `campaign:${id}`, why);
  revalidatePath("/admin/templates");
}

function Fields({ t, cats }: { t?: Awaited<ReturnType<typeof db.template.findFirst>>; cats: { slug: string; name: string }[] }) {
  const f = "field", l = "label", i = "input h-10";
  return (
    <form action={save} className={`grid gap-3 sm:grid-cols-2 ${t ? "lg:grid-cols-4" : ""}`}>
      <input type="hidden" name="id" value={t?.id ?? ""} />
      <div className={f}><label className={l}>Name<input name="name" required maxLength={60} defaultValue={t?.name} className={i} /></label></div>
      <div className={f}><label className={l}>Tag line<input name="eyebrow" required maxLength={30} defaultValue={t?.eyebrow} placeholder="DIWALI OFFER" className={i} /></label></div>
      <div className={`${f} sm:col-span-2`}><label className={l}>Default headline<input name="headline" required minLength={3} maxLength={60} defaultValue={t?.headline} className={i} /></label></div>
      <div className={f}><label className={l}>Category<select name="category" defaultValue={t?.category ?? ""} className={i}><option value="">All categories</option>{cats.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label></div>
      <div className={f}><label className={l}>Plan<select name="minPlan" defaultValue={t?.minPlan ?? "business"} className={i}><option value="business">Business and Premium</option><option value="premium">Premium only</option></select></label></div>
      <div className={f}><label className={l}>Colour<input name="accent" type="color" defaultValue={t?.accent ?? "#1f4e46"} className="h-10 w-full rounded-xl border border-gray-200 bg-white p-1" /></label></div>
      <div className="grid grid-cols-2 gap-2"><div className={f}><label className={l}>From<input name="startsAt" type="date" defaultValue={day(t?.startsAt ?? null)} className={i} /></label></div>
        <div className={f}><label className={l}>Until<input name="endsAt" type="date" defaultValue={day(t?.endsAt ?? null)} className={i} /></label></div></div>
      <div className={`sm:col-span-2 ${t ? "lg:col-span-4" : ""}`}><button className="btn-primary h-10">{t ? "Save changes" : "Create template"}</button></div>
    </form>
  );
}

export default async function Templates() {
  await requireAdmin("templates");
  const [templates, cats, creatives] = await Promise.all([
    db.template.findMany({ orderBy: { id: "asc" }, include: { _count: { select: { campaigns: { where: { status: { not: "draft" } } } } } } }),
    db.category.findMany({ select: { slug: true, name: true } }),
    db.campaign.findMany({ where: { templateId: { not: null }, status: { not: "draft" } }, orderBy: { createdAt: "desc" }, take: 30, include: { business: { select: { id: true, name: true } } } }),
  ]);
  const now = new Date();
  return (
    <main className="space-y-10">
      <section className="space-y-4"><PageHeader title="Creative templates" sub={<>Owners on the Business and Premium plans pick from enabled templates for their category. Dates limit a template to a season, such as a festival.</>}>
        <Drawer label="New template" primary icon={<Plus size={16} />}>
          <Fields cats={cats} />
        </Drawer>
      </PageHeader>
        <ul className="divide-y divide-gray-200 rounded-[1.25rem] border border-gray-200/80 bg-white">
          {templates.map((t) => {
            const live = t.enabled && (!t.startsAt || t.startsAt <= now) && (!t.endsAt || t.endsAt >= now);
            return (
              <li key={t.id} className="space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3"><span className="size-5 rounded-md" style={{ background: t.accent }} />
                    <b className="font-medium">{t.name}</b>
                    <span className="text-xs text-gray-500">{t.category ?? "all categories"} · {t.minPlan === "premium" ? "Premium" : "Business+"} · used {t._count.campaigns}×</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs ${live ? "bg-pine-100 text-pine-800" : "bg-gray-100 text-gray-600"}`}>{live ? "Live" : t.enabled ? "Scheduled" : "Off"}</span></div>
                  <div className="flex gap-2"><Act action={toggle} fields={{ id: t.id }}>{t.enabled ? "Disable" : "Enable"}</Act><Act action={duplicate} fields={{ id: t.id }}>Duplicate</Act></div>
                </div>
                <details><summary className="cursor-pointer text-sm text-gray-600">Edit</summary><div className="pt-3"><Fields t={t} cats={cats} /></div></details>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="space-y-3"><h2 className="text-xl font-semibold tracking-tight">Recent creatives</h2>
        <ul className="divide-y divide-gray-200 rounded-[1.25rem] border border-gray-200/80 bg-white text-sm">
          {creatives.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <span><Link href={`/dashboard/${c.business.id}/promote?c=${c.id}`} className="font-medium hover:underline">{c.name}</Link> <span className="text-gray-500">· {c.business.name} · {c.createdAt.toLocaleDateString("en-IN")}</span></span>
              {c.status === "removed" ? <span className="text-xs text-red-700">Taken down</span> : <Act action={takeDown} fields={{ id: c.id }} ask="Reason for takedown" className="bg-red-700">Take down</Act>}
            </li>
          ))}
          {!creatives.length && <li className="p-4 text-gray-500">No creatives yet.</li>}
        </ul>
      </section>
    </main>
  );
}
