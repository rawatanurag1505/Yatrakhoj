import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { canAccess, landing } from "@/lib/roles";
import { db } from "@/lib/db";
import { range } from "@/lib/analytics";
import { isStale } from "@/lib/destination";
import { rupees } from "@/lib/payments";
export const dynamic = "force-dynamic";
const PERIODS = [7, 30, 90];

// ponytail: top lists are aggregated in JS from one row per business; move to SQL GROUP BY past ~10k businesses
const top = (rows: { key: string; n: number }[]) =>
  [...rows.reduce((m, r) => m.set(r.key, (m.get(r.key) ?? 0) + r.n), new Map<string, number>())].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const me = await requireAdmin("any");
  if (!canAccess(me, "dashboard")) redirect(landing(me)!);
  const asked = Number((await searchParams).days);
  const days = PERIODS.includes(asked) ? asked : 30;
  const since = new Date(Date.now() - days * 86400_000), recent = { createdAt: { gt: since } };

  const [total, active, pending, newBiz, paid, enquiries, reviews, users, newUsers, queue, perBiz, plans, money, toApprove, campaigns, ev] = await Promise.all([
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
    db.campaign.count({ where: { status: "active" } }),
    db.event.groupBy({ by: ["type"], where: { day: { gte: range(days).from } }, _count: true }),
  ]);
  const dueReview = (await db.destination.findMany({ select: { reviewedAt: true } })).filter((x) => isStale(x.reviewedAt)).length;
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
    ["Users", users], ["Active campaigns", campaigns], [`New users (${days}d)`, newUsers],
    [`Profile views (${days}d)`, e.profile_view ?? 0], [`Searches (${days}d)`, e.search_performed ?? 0], [`Phone clicks (${days}d)`, e.call_click ?? 0], [`Direction clicks (${days}d)`, e.directions_click ?? 0],
  ];
  const headline = cards.filter(([l]) => ["Businesses", "Users", `WhatsApp enquiries (${days}d)`, `Collected (${days}d, incl. GST)`].includes(l));
  const rest = cards.filter((c) => !headline.includes(c));
  const QUICK: [string, string, string][] = [["Review listings", `${pending} waiting for approval`, "/admin/approvals"], ["Offline payments", `${toApprove} to approve`, "/admin/payments?status=pending_approval"], ["Reviews to check", `${queue} in the queue`, "/admin/approvals"], ["Destinations", `${dueReview} due for review`, "/admin/destinations"], ["Messages", "Contact form inbox", "/admin/messages"]];
  const tile = ([label, value, href]: (typeof cards)[number], big = false) => {
    const body = <><p className="text-sm text-gray-500">{label}</p><p className={`font-extrabold tracking-tight text-pine-800 ${big ? "text-3xl" : "text-2xl"}`}>{value}</p></>;
    return href ? <Link key={label} href={href} className="panel lift p-4">{body}</Link> : <div key={label} className="panel p-4">{body}</div>;
  };
  return (
    <main className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.035em]">Dashboard</h1><p className="text-sm text-gray-500">What is happening across the directory.</p></div>
        <div className="flex gap-2 text-sm">{PERIODS.map((d) => <Link key={d} href={`/admin?days=${d}`} className={`rounded-xl border px-3 py-1.5 font-medium ${d === days ? "border-pine-800 bg-pine-800 text-white" : "border-gray-200 bg-white text-gray-600"}`}>{d} days</Link>)}</div>
      </div>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-[1.25rem] bg-pine-800 p-6 text-white">
        <div><h2 className="text-xl font-extrabold">Welcome to your control centre</h2><p className="mt-1 text-sm text-pine-100">Review new listings, check payments and keep an eye on enquiries.</p></div>
        <Link href="/admin/approvals" className="btn-primary h-11">{pending ? `Review ${pending} pending listing${pending === 1 ? "" : "s"}` : "Open approvals"}</Link>
      </section>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{headline.map((c) => tile(c, true))}</div>
      <section className="panel space-y-3 p-5"><h2 className="font-bold text-pine-800">Quick actions</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{QUICK.map(([t, d, h]) => <Link key={t} href={h} className="lift rounded-xl border border-gray-200 p-3.5"><b className="block text-sm text-pine-800">{t}</b><span className="text-xs text-gray-500">{d}</span></Link>)}</div></section>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{rest.map((c) => tile(c))}</div>
      <p className="text-xs text-gray-500">Views and clicks are unique per visitor per day, excluding bots, admins and each business&apos;s own team.</p>
      <div className="grid gap-6 sm:grid-cols-2">
        {([["Popular destinations", dests], ["Popular categories", cats]] as const).map(([title, rows]) => (
          <section key={title} className="panel p-5"><h2 className="mb-2 font-bold text-pine-800">{title} <span className="text-sm font-normal text-gray-500">by enquiries, {days}d</span></h2>
            <ol className="space-y-1 text-sm">{rows.map(([k, n]) => <li key={k} className="flex justify-between border-b border-gray-100 py-1.5"><span>{k}</span><span className="font-bold tabular-nums text-pine-800">{n}</span></li>)}</ol>
            {!rows.length && <p className="text-sm text-gray-500">No data yet.</p>}</section>
        ))}
      </div>
    </main>
  );
}
