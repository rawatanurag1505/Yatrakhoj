import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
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

  const [total, active, pending, newBiz, paid, enquiries, reviews, users, newUsers, owners, queue, perBiz, plans, money, toApprove, campaigns, openReports, ev] = await Promise.all([
    db.business.count(),
    db.business.count({ where: { status: "approved" } }),
    db.business.count({ where: { status: "pending" } }),
    db.business.count({ where: recent }),
    db.business.findMany({ where: { status: "approved", plan: { not: "free" } }, select: { plan: true } }),
    db.enquiry.count({ where: recent }),
    db.review.count({ where: { status: "published", ...recent } }),
    db.user.count(),
    db.user.count({ where: recent }),
    db.user.count({ where: { businesses: { some: {} } } }),
    db.review.count({ where: { OR: [{ status: "pending" }, { reports: { gt: 0 } }] } }),
    db.business.findMany({ select: { destination: { select: { name: true } }, category: { select: { name: true } }, _count: { select: { enquiries: { where: recent } } } } }),
    db.plan.findMany(),
    // collected = paid minus refunds, by payment date, GST included
    db.payment.aggregate({ where: { status: { in: ["paid", "partially_refunded", "refunded"] }, paidAt: { gt: since } }, _sum: { totalPaise: true, refundedPaise: true } }),
    db.payment.count({ where: { status: "pending_approval" } }),
    db.campaign.count({ where: { status: "active" } }),
    db.report.count({ where: { resolvedAt: null } }),
    db.event.groupBy({ by: ["type"], where: { day: { gte: range(days).from } }, _count: true }),
  ]);
  const dueReview = (await db.destination.findMany({ select: { reviewedAt: true } })).filter((x) => isStale(x.reviewedAt)).length;
  const e = Object.fromEntries(ev.map((x) => [x.type, x._count])) as Record<string, number>;
  const price = new Map(plans.map((p) => [p.key, p.pricePaise]));
  const planValue = paid.reduce((s, b) => s + (price.get(b.plan) ?? 0), 0);
  const dests = top(perBiz.map((b) => ({ key: b.destination.name, n: b._count.enquiries })));
  const cats = top(perBiz.map((b) => ({ key: b.category.name, n: b._count.enquiries })));

  // Work waiting for a person, then everything else as plain rows. Zero queues stay listed, only quieter.
  const queues: [string, number, string, string][] = [
    ["Listings to approve", pending, "/admin/approvals", "New registrations"],
    ["Offline payments", toApprove, "/admin/payments?status=pending_approval", "Waiting for your approval"],
    ["Open listing reports", openReports, "/admin/approvals#reports", "Reported listings and photos"],
    ["Reviews to check", queue, "/admin/approvals", "Pending or reported"],
    ["Destinations", dueReview, "/admin/destinations", "Guides due for review"],
  ];
  const groups: [string, [string, number, string?][]][] = [
    ["Listings", [["All businesses", total, "/admin/businesses"], ["Active (approved)", active], [`New registrations (${days}d)`, newBiz], ["Paid businesses", paid.length], ["Active campaigns", campaigns]]],
    ["People", [["Users", users], ["Business owners", owners], [`New users (${days}d)`, newUsers], [`Reviews published (${days}d)`, reviews]]],
    [`Traveller activity (${days}d)`, [["Searches", e.search_performed ?? 0], ["Profile views", e.profile_view ?? 0], ["WhatsApp enquiries", enquiries], ["Phone clicks", e.call_click ?? 0], ["Direction clicks", e.directions_click ?? 0], ["Listing saves", e.save ?? 0, "/admin/analytics"]]],
  ];
  const num = "font-mono font-semibold tabular-nums tracking-tight";
  return (
    <main className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-pine-900">Dashboard</h1>
        <nav aria-label="Period" className="flex rounded-xl bg-gray-100 p-1 text-sm">{PERIODS.map((d) => <Link key={d} href={`/admin?days=${d}`} aria-current={d === days ? "page" : undefined} className={`rounded-lg px-3 py-1.5 font-medium ${d === days ? "bg-white font-semibold text-pine-900 shadow-[0_1px_3px_rgba(18,59,93,0.14)]" : "text-gray-600 hover:text-pine-900"}`}>{d} days</Link>)}</nav>
      </div>

      <div className="rise grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <section className="flex flex-col justify-between gap-8 rounded-3xl bg-pine-900 p-6 text-white md:p-8">
          <Link href="/admin/payments?status=paid" className="group block">
            <p className="text-sm text-pine-200">Collected in {days} days, incl. GST</p>
            <p className={`${num} mt-2 text-4xl md:text-5xl`}>{rupees((money._sum.totalPaise ?? 0) - (money._sum.refundedPaise ?? 0))}</p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-orange-300">View payments <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" /></p>
          </Link>
          <dl className="flex flex-wrap gap-x-10 gap-y-4 border-t border-white/15 pt-5">
            <div><dt className="text-xs text-pine-200">Active plan value per term</dt><dd className={`${num} text-xl`}>{rupees(planValue)}</dd></div>
            <div><dt className="text-xs text-pine-200">Paid businesses</dt><dd className={`${num} text-xl`}>{paid.length}</dd></div>
          </dl>
        </section>

        <section aria-labelledby="todo">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="todo" className="font-bold text-pine-900">Needs attention</h2>
            <Link href="/admin/messages" className="text-sm font-semibold text-pine-700 hover:underline">Contact messages</Link>
          </div>
          <ul className="mt-2 divide-y divide-gray-200 border-y border-gray-200">
            {queues.map(([label, n, href, note]) => (
              <li key={label}><Link href={href} className="group flex items-center gap-4 rounded-lg px-1 py-3.5 hover:bg-gray-50">
                <span className={`${num} w-12 text-2xl ${n ? "text-orange-700" : "text-gray-400"}`}>{n}</span>
                <span className="min-w-0 flex-1"><span className="block font-semibold text-pine-900">{label}</span><span className="block text-sm text-gray-500">{note}</span></span>
                <ArrowRight size={16} className="text-gray-400 transition-transform group-hover:translate-x-1" />
              </Link></li>
            ))}
          </ul>
        </section>
      </div>

      <div className="rise grid gap-x-10 gap-y-8 md:grid-cols-2 xl:grid-cols-3" style={{ "--i": 1 } as React.CSSProperties}>
        {groups.map(([title, rows]) => (
          <section key={title} className="border-t-2 border-pine-900 pt-3">
            <h2 className="font-bold text-pine-900">{title}</h2>
            <dl className="mt-1 divide-y divide-gray-200">
              {rows.map(([label, value, href]) => (
                <div key={label} className="flex items-baseline justify-between gap-3 py-2.5 text-sm">
                  <dt className="text-gray-600">{href ? <Link href={href} className="font-semibold text-pine-700 hover:underline">{label}</Link> : label}</dt>
                  <dd className={`${num} text-base text-pine-900`}>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <p className="max-w-[65ch] text-xs text-gray-500">Views, clicks and saves are unique per visitor per day, excluding bots, admins and each business&apos;s own team.</p>

      <div className="rise grid gap-x-10 gap-y-8 md:grid-cols-2" style={{ "--i": 2 } as React.CSSProperties}>
        {([["Popular destinations", dests], ["Popular categories", cats]] as const).map(([title, rows]) => (
          <section key={title} className="border-t border-gray-200 pt-4">
            <h2 className="font-bold text-pine-900">{title} <span className="text-sm font-normal text-gray-500">by enquiries, {days}d</span></h2>
            <ol className="mt-3 space-y-3 text-sm">{rows.map(([k, n]) => (
              <li key={k}><div className="flex justify-between gap-3"><span>{k}</span><span className={`${num} text-pine-900`}>{n}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-gray-100" aria-hidden="true"><div className="h-full rounded-full bg-pine-600" style={{ width: `${(n / rows[0][1]) * 100}%` }} /></div></li>
            ))}</ol>
            {!rows.length && <p className="mt-2 text-sm text-gray-500">No enquiries in this period yet. They show here once travellers message a business.</p>}
          </section>
        ))}
      </div>
    </main>
  );
}
