import Section from "@/components/Section";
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
  const f = "field", l = "label", i = "input";
  return (
    <form action={save} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={t?.id ?? ""} />
      <div className={f}><label className={l}>Name<input name="name" required maxLength={60} defaultValue={t?.name} className={i} /></label></div>
      <div className={f}><label className={l}>Tag line<input name="eyebrow" required maxLength={30} defaultValue={t?.eyebrow} placeholder="DIWALI OFFER" className={i} /></label></div>
      <div className={`${f} sm:col-span-2`}><label className={l}>Default headline<input name="headline" required minLength={3} maxLength={60} defaultValue={t?.headline} className={i} /></label></div>
      <div className={f}><label className={l}>Category<select name="category" defaultValue={t?.category ?? ""} className={i}><option value="">All categories</option>{cats.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label></div>
      <div className={f}><label className={l}>Plan<select name="minPlan" defaultValue={t?.minPlan ?? "business"} className={i}><option value="business">Business and Premium</option><option value="premium">Premium only</option></select></label></div>
      <div className={f}><label className={l}>Colour<input name="accent" type="color" defaultValue={t?.accent ?? "#1f4e46"} className="h-11 w-full rounded-xl border border-gray-200 bg-white p-1" /></label></div>
      <div className="grid grid-cols-2 gap-4 sm:col-span-2"><div className={f}><label className={l}>From<input name="startsAt" type="date" defaultValue={day(t?.startsAt ?? null)} className={i} /></label></div>
        <div className={f}><label className={l}>Until<input name="endsAt" type="date" defaultValue={day(t?.endsAt ?? null)} className={i} /></label></div></div>
      <div className="sm:col-span-2"><button className="btn-primary h-11 w-full">{t ? "Save changes" : "Create template"}</button></div>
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
    <main className="space-y-6">
      <PageHeader title="Creative templates" sub={<>Owners on the Business and Premium plans pick from enabled templates for their category. Dates limit a template to a season, such as a festival.</>}>
        <Drawer label="New template" primary icon={<Plus size={16} />}>
          <Fields cats={cats} />
        </Drawer>
      </PageHeader>
      <Section title="Templates" count={templates.length} empty="No templates yet. Add one so owners can make promotions.">
        {templates.map((t) => {
          const live = t.enabled && (!t.startsAt || t.startsAt <= now) && (!t.endsAt || t.endsAt >= now);
          return (
            <div key={t.id} className="grid items-center gap-x-5 gap-y-3 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] xl:grid-cols-[9rem_minmax(0,1fr)_auto]">
              {/* what the owner's creative starts from: the colour, tag line and headline */}
              <div aria-hidden className={`flex aspect-[16/10] w-36 flex-col justify-end rounded-lg p-2.5 text-white ${live ? "" : "opacity-50"}`} style={{ background: t.accent }}>
                <p className="truncate text-[9px] font-bold tracking-wider">{t.eyebrow}</p>
                <p className="line-clamp-2 text-xs leading-tight font-semibold">{t.headline}</p>
              </div>
              <div className="min-w-0"><p className="flex flex-wrap items-center gap-2"><b className="text-base text-pine-900">{t.name}</b>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${live ? "bg-pine-100 text-pine-800" : "bg-gray-100 text-gray-600"}`}>{live ? "Live" : t.enabled ? "Scheduled" : "Off"}</span></p>
                <p className="text-gray-600">{cats.find((c) => c.slug === t.category)?.name ?? "All categories"} · {t.minPlan === "premium" ? "Premium" : "Business and Premium"} · used <span className="font-mono">{t._count.campaigns}</span> times</p></div>
              <div className="flex flex-wrap items-start gap-2 sm:col-start-2 xl:col-start-auto xl:justify-end">
                <Drawer label="Edit" ariaLabel={`Edit ${t.name}`} title={t.name}><Fields t={t} cats={cats} /></Drawer>
                <Act action={duplicate} fields={{ id: t.id }}>Duplicate</Act>
                <Act action={toggle} fields={{ id: t.id }}>{t.enabled ? "Disable" : "Enable"}</Act>
              </div>
            </div>
          );
        })}
      </Section>
      <Section title="Recent creatives" count={creatives.length} empty="No creatives yet. What owners make from these templates appears here.">
        {creatives.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0"><Link href={`/dashboard/${c.business.id}/promote?c=${c.id}`} className="font-semibold text-pine-900 hover:underline">{c.name}</Link><p className="text-gray-600">{c.business.name} · {c.createdAt.toLocaleDateString("en-IN")}</p></div>
            {c.status === "removed" ? <span className="text-xs font-medium text-red-700">Taken down</span> : <Act action={takeDown} fields={{ id: c.id }} ask="Reason for takedown" tone="danger">Take down</Act>}
          </div>
        ))}
      </Section>
    </main>
  );
}
