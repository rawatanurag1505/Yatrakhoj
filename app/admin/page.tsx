import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { range } from "@/lib/analytics";
import { rupees } from "@/lib/payments";
export const dynamic = "force-dynamic";
const PERIODS = [7, 30, 90];

// ponytail: top lists are aggregated in JS from one row per business; move to SQL GROUP BY past ~10k businesses
const top = (rows: { key: string; n: number }[]) =>
  [...rows.reduce((m, r) => m.set(r.key, (m.get(r.key) ?? 0) + r.n), new Map<string, number>())].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireAdmin();
  const asked = Number((await searchParams).days);
  const days = PERIODS.includes(asked) ? asked : 30;
  const since = new Date(Date.now() - days * 86400_000), recent = { createdAt: { gt: since } };

  const [total, active, pending, newBiz, paid, enquiries, reviews, users, newUsers, queue, perBiz, plans, money, toApprove, ev] = await Promise.all([
    db.business.count(),
    db.business.count({ where: { status: "approved" } }),
    db.business.count({ where: { status: "pending" } }),
    db.business.count({ where: recent }),
    db.business.findMany({ where: { status: "approved", plan: { not: "free" } }, select: { plan: true } }),
    db.enquiry.count({ where: recent }),
    db.review.count({ where: { status: "published", ...recent } }),
    db.user.count(),
    db.user.count({ where: recent }),
    db.review.count({ where: { OR: [{ status: "pending" }, { reports: { gt: 0 } }] } }),
    db.business.findMany({ select: { destination: { select: { name: true } }, category: { select: { name: true } }, _count: { select: { enquiries: { where: recent } } } } }),
    db.plan.findMany(),
    // collected = paid minus refunds, by payment date, GST included
    db.payment.aggregate({ where: { status: { in: ["paid", "partially_refunded", "refunded"] }, paidAt: { gt: since } }, _sum: { totalPaise: true, refundedPaise: true } }),
    db.payment.count({ where: { status: "pending_approval" } }),
    db.event.groupBy({ by: ["type"], where: { day: { gte: range(days).from } }, _count: true }),
  ]);
  const e = Object.fromEntries(ev.map((x) => [x.type, x._count])) as Record<string, number>;
  const price = new Map(plans.map((p) => [p.key, p.pricePaise]));
  const planValue = paid.reduce((s, b) => s + (price.get(b.plan) ?? 0), 0);
  const dests = top(perBiz.map((b) => ({ key: b.destination.name, n: b._count.enquiries })));
  const cats = top(perBiz.map((b) => ({ key: b.category.name, n: b._count.enquiries })));

  const cards: [string, string | number, string?][] = [
    ["Businesses", total], ["Active (approved)", active], ["Waiting approval", pending, "/admin/approvals"],
    [`New registrations (${days}d)`, newBiz], ["Paid businesses", paid.length], ["Active plan value / term", rupees(planValue)],
    [`Collected (${days}d, incl. GST)`, rupees((money._sum.totalPaise ?? 0) - (money._sum.refundedPaise ?? 0)), "/admin/payments?status=paid"],
    ["Offline payments to approve", toApprove, "/admin/payments?status=pending_approval"],
    [`WhatsApp enquiries (${days}d)`, enquiries], [`Reviews published (${days}d)`, reviews], ["Reviews to check", queue, "/admin/approvals"],
    ["Users", users], [`New users (${days}d)`, newUsers],
    [`Profile views (${days}d)`, e.profile_view ?? 0], [`Searches (${days}d)`, e.search_performed ?? 0], [`Phone clicks (${days}d)`, e.call_click ?? 0], [`Direction clicks (${days}d)`, e.directions_click ?? 0],
  ];
  return (
    <main className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.03em]">Dashboard</h1>
        <div className="flex gap-2 text-sm">{PERIODS.map((d) => <Link key={d} href={`/admin?days=${d}`} className={`rounded border px-3 py-1 ${d === days ? "bg-gray-900 text-white" : ""}`}>{d} days</Link>)}</div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map(([label, value, href]) => {
          const body = <><p className="text-xs text-gray-600">{label}</p><p className="font-mono text-2xl font-semibold tracking-tight">{value}</p></>;
          return href ? <Link key={label} href={href} className="rounded-2xl border border-gray-200/80 bg-white p-4 hover:shadow">{body}</Link> : <div key={label} className="rounded-2xl border border-gray-200/80 bg-white p-4">{body}</div>;
        })}
      </div>
      <p className="text-xs text-gray-500">Views and clicks are unique per visitor per day, excluding bots, admins and each business&apos;s own team.</p>
      <div className="grid gap-6 sm:grid-cols-2">
        {([["Popular destinations", dests], ["Popular categories", cats]] as const).map(([title, rows]) => (
          <section key={title}><h2 className="mb-2 font-semibold">{title} <span className="text-sm font-normal text-gray-500">by enquiries, {days}d</span></h2>
            <ol className="space-y-1 text-sm">{rows.map(([k, n]) => <li key={k} className="flex justify-between border-b py-1"><span>{k}</span><span className="tabular-nums">{n}</span></li>)}</ol>
            {!rows.length && <p className="text-sm text-gray-500">No data yet.</p>}</section>
        ))}
      </div>
    </main>
  );
}
