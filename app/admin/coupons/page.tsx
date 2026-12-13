import Section from "@/components/Section";
import { Plus } from "@phosphor-icons/react/dist/ssr";
import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import { redirect } from "next/navigation";
import { audit, requireAdmin } from "@/lib/admin";
import { describe, normalize } from "@/lib/coupons";
import { db } from "@/lib/db";
import { istDay } from "@/lib/ist";
import Act from "../Act";
export const dynamic = "force-dynamic";
export const metadata = { title: "Coupons" };

const day = (v: FormDataEntryValue | null, end = false) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? new Date(`${v}T${end ? "23:59:59.999" : "00:00:00"}+05:30`) : null);
const fail = (m: string) => redirect(`/admin/coupons?err=${encodeURIComponent(m)}`);

async function create(f: FormData) {
  "use server";
  const admin = await requireAdmin("coupons"), s = (k: string) => String(f.get(k) ?? "").trim();
  const code = normalize(s("code")), kind = s("kind") === "flat" ? "flat" : "percent", n = Number(s("value")), maxUses = Number(s("maxUses")) || null;
  const value = kind === "flat" ? Math.round(n * 100) : Math.round(n); // flat is typed in rupees, stored in paise
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) fail("Code: 3 to 30 letters, digits, - or _");
  if (kind === "percent" ? !(value >= 1 && value <= 100) : !(value >= 100)) fail(kind === "percent" ? "Percent must be 1 to 100" : "Flat amount must be at least ₹1");
  const startsAt = day(f.get("startsAt")), endsAt = day(f.get("endsAt"), true);
  if (startsAt && endsAt && endsAt < startsAt) fail("The end date is before the start date");
  if (await db.coupon.findUnique({ where: { code } })) fail("That code already exists");
  const keys = new Set((await db.plan.findMany()).map((p) => p.key)), plans = f.getAll("plans").map(String).filter((k) => keys.has(k)).join(",");
  const c = await db.coupon.create({ data: { code, kind, value, maxUses, startsAt, endsAt, plans, createdBy: admin.id } });
  await audit(admin.id, "coupon.create", `coupon:${c.id}`, `${code} · ${describe(c)}`);
  redirect("/admin/coupons");
}

async function toggle(f: FormData) {
  "use server";
  const admin = await requireAdmin("coupons"), c = await db.coupon.findUnique({ where: { id: Number(f.get("id")) } });
  if (!c) return;
  await db.coupon.update({ where: { id: c.id }, data: { enabled: !c.enabled } });
  await audit(admin.id, c.enabled ? "coupon.disable" : "coupon.enable", `coupon:${c.id}`, c.code);
  redirect("/admin/coupons");
}

const ist = (d: Date | null) => (d ? istDay(d) : "any");

export default async function Coupons({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  await requireAdmin("coupons");
  const [sp, plans, list, used] = await Promise.all([
    searchParams, db.plan.findMany({ where: { pricePaise: { gt: 0 } }, orderBy: { sort: "asc" } }), db.coupon.findMany({ orderBy: { id: "desc" } }),
    db.payment.groupBy({ by: ["couponId"], where: { couponId: { not: null }, status: { in: ["paid", "pending_approval", "partially_refunded", "refunded"] } }, _count: true, _sum: { discountPaise: true } }),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Coupons" sub="Discount codes for plan purchases. One use per business.">
        <Drawer label="Create coupon" primary icon={<Plus size={16} />}>
          <form action={create} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field"><label className="label" htmlFor="code">Code</label><input id="code" name="code" required maxLength={30} className="input font-mono uppercase" /></div>
          <div className="field"><label className="label" htmlFor="kind">Type</label><select id="kind" name="kind" className="input"><option value="percent">Percent off</option><option value="flat">Flat ₹ off</option></select></div>
          <div className="field"><label className="label" htmlFor="value">Amount (% or ₹)</label><input id="value" name="value" required type="number" min="1" step="1" className="input" /></div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field"><label className="label" htmlFor="maxUses">Total uses (blank = no limit)</label><input id="maxUses" name="maxUses" type="number" min="1" className="input" /></div>
          <div className="field"><label className="label" htmlFor="startsAt">Valid from (IST)</label><input id="startsAt" name="startsAt" type="date" className="input" /></div>
          <div className="field"><label className="label" htmlFor="endsAt">Valid through (IST)</label><input id="endsAt" name="endsAt" type="date" className="input" /></div>
        </div>
        <fieldset className="flex flex-wrap gap-4 text-sm"><legend className="label">Plans (none ticked = every plan)</legend>
          {plans.map((p) => <label key={p.key} className="flex items-center gap-2"><input type="checkbox" name="plans" value={p.key} />{p.name}</label>)}</fieldset>
        <p className="hint">One use per business. The discount comes off the plan price before GST. A coupon never takes the price below ₹1.</p>
        <button className="btn-primary h-11 w-full">Create coupon</button>
      </form>
        </Drawer>
      </PageHeader>
      {sp.err && <p role="alert" className="notice border-red-200 bg-red-50 text-red-800">{sp.err}</p>}
      <Section title="Codes" count={list.length} empty="No coupons yet. Create one and give the code to a business; it comes off the plan price at checkout.">
        {list.map((c) => {
          const u = used.find((x) => x.couponId === c.id);
          return (
            <div key={c.id} className="grid items-center gap-x-6 gap-y-2 py-3 lg:grid-cols-[minmax(0,1fr)_14rem_9rem_auto]">
              <div className="min-w-0"><p className="flex flex-wrap items-center gap-2"><span className={`font-mono text-base font-semibold ${c.enabled ? "text-pine-900" : "text-gray-500 line-through"}`}>{c.code}</span>
                <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-800">{describe(c)}</span>
                {!c.enabled && <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">Off</span>}</p>
                <p className="text-gray-600">{c.plans ? `Plans: ${c.plans.split(",").join(", ")}` : "Every plan"}</p></div>
              <p className="text-gray-600">{c.startsAt || c.endsAt ? <span className="font-mono text-xs">{ist(c.startsAt)} to {ist(c.endsAt)}</span> : "No date limit"}</p>
              <p><span className="font-mono">{u?._count ?? 0}{c.maxUses ? ` / ${c.maxUses}` : ""}</span> used<span className="block text-xs text-gray-500">₹{((u?._sum.discountPaise ?? 0) / 100).toLocaleString("en-IN")} given</span></p>
              <div className="lg:justify-self-end"><Act action={toggle} fields={{ id: c.id }}>{c.enabled ? "Switch off" : "Switch on"}</Act></div>
            </div>);
        })}
      </Section>
    </div>
  );
}
