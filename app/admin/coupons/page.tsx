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

const ist = (d: Date | null) => (d ? istDay(d) : "–");

export default async function Coupons({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  await requireAdmin("coupons");
  const [sp, plans, list, used] = await Promise.all([
    searchParams, db.plan.findMany({ where: { pricePaise: { gt: 0 } }, orderBy: { sort: "asc" } }), db.coupon.findMany({ orderBy: { id: "desc" } }),
    db.payment.groupBy({ by: ["couponId"], where: { couponId: { not: null }, status: { in: ["paid", "pending_approval", "partially_refunded", "refunded"] } }, _count: true, _sum: { discountPaise: true } }),
  ]);
  return (
    <div className="space-y-8">
      <PageHeader title="Coupons">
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
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-gray-500 uppercase"><tr><th className="py-2">Code</th><th>Offer</th><th>Plans</th><th>Valid</th><th>Used</th><th>Discount given</th><th /></tr></thead>
        <tbody>{list.map((c) => {
          const u = used.find((x) => x.couponId === c.id);
          return (
            <tr key={c.id} className={`border-t border-gray-200 ${c.enabled ? "" : "text-gray-400"}`}>
              <td className="py-2 font-mono font-semibold">{c.code}</td><td>{describe(c)}</td><td>{c.plans || "all"}</td>
              <td className="font-mono text-xs">{ist(c.startsAt)} to {ist(c.endsAt)}</td>
              <td>{u?._count ?? 0}{c.maxUses ? ` / ${c.maxUses}` : ""}</td><td>₹{((u?._sum.discountPaise ?? 0) / 100).toLocaleString("en-IN")}</td>
              <td><Act action={toggle} fields={{ id: c.id }}>{c.enabled ? "Switch off" : "Switch on"}</Act></td>
            </tr>);
        })}</tbody>
      </table>
      {!list.length && <p className="text-gray-500">No coupons yet.</p>}
    </div>
  );
}
