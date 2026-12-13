import PageHeader from "@/components/PageHeader";
import { requireSales } from "@/lib/admin";
import { mine, STAGES } from "@/lib/crm";
import { db } from "@/lib/db";
import { rupees } from "@/lib/payments";
export const dynamic = "force-dynamic";

const FUNNEL = STAGES.filter(([k]) => k !== "lost");
const idx = (s: string) => FUNNEL.findIndex(([k]) => k === s);

// CRM-10: pipeline by stage, funnel, revenue by executive, renewals due, lost reasons. Executives see their own numbers.
export default async function Reports({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const u = await requireSales(), d = [30, 90, 365].includes(Number((await searchParams).d)) ? Number((await searchParams).d) : 90;
  const since = new Date(Date.now() - d * 86400_000), scope = mine(u);
  const [byStage, prospects, reached, pays, renewals, lost, execs] = await Promise.all([
    db.prospect.groupBy({ by: ["stage"], where: scope, _count: true }),
    db.prospect.findMany({ where: scope, select: { id: true, stage: true } }),
    db.activity.findMany({ where: { kind: "stage", prospect: scope }, select: { prospectId: true, stage: true } }),
    // collected = paid minus refunds, GST included, by payment date: the same rule as the admin dashboard.
    // ponytail: summed in memory; a SQL group-by when payments run into the tens of thousands
    db.payment.findMany({ where: { status: { in: ["paid", "partially_refunded", "refunded"] }, paidAt: { gte: since }, ...(u.isAdmin ? {} : { business: { createdById: u.id } }) },
      select: { totalPaise: true, refundedPaise: true, business: { select: { createdById: true } } } }),
    db.business.count({ where: { plan: { not: "free" }, planExpiresAt: { gte: new Date(), lte: new Date(Date.now() + 60 * 86400_000) }, ...(u.isAdmin ? {} : { createdById: u.id }) } }),
    db.prospect.groupBy({ by: ["lostReason"], where: { ...scope, stage: "lost" }, _count: true, orderBy: { _count: { lostReason: "desc" } } }),
    db.user.findMany({ where: { OR: [{ isSales: true }, { isAdmin: true }] }, select: { id: true, name: true, mobile: true } }),
  ]);
  // funnel = prospects that ever reached each stage (a lost one still counts for the stages it got to)
  const best = new Map(prospects.map((p) => [p.id, Math.max(0, idx(p.stage))])); // lost isn't a funnel stage; everyone was a lead
  for (const a of reached) best.set(a.prospectId, Math.max(best.get(a.prospectId) ?? 0, idx(a.stage ?? "")));
  const funnel = FUNNEL.map(([, l], i) => [l, [...best.values()].filter((b) => b >= i).length] as const);
  const rev = new Map<string, number>();
  for (const p of pays) {
    const who = execs.find((e) => e.id === p.business.createdById), key = who ? who.name ?? who.mobile : "Self-serve (no executive)";
    rev.set(key, (rev.get(key) ?? 0) + p.totalPaise - p.refundedPaise);
  }
  const count = (s: string) => byStage.find((x) => x.stage === s)?._count ?? 0, top = Math.max(1, funnel[0][1]);
  const box = "space-y-3 border-t-2 border-pine-900 pt-3";
  return (
    <main className="space-y-6">
      <PageHeader title="Reports" sub={u.isAdmin ? "Whole team." : "Your prospects and accounts."}>
        <nav aria-label="Revenue period" className="flex rounded-xl bg-gray-100 p-1 text-sm">
          {[30, 90, 365].map((x) => <a key={x} href={`?d=${x}`} aria-current={x === d ? "page" : undefined} className={`rounded-lg px-3 py-1.5 ${x === d ? "bg-white font-semibold text-pine-900 shadow-[0_1px_3px_rgba(18,59,93,0.14)]" : "text-gray-600"}`}>{x} days</a>)}
        </nav>
      </PageHeader>
      <dl className="grid grid-cols-2 gap-x-8 gap-y-4 rounded-2xl bg-pine-900 p-6 text-white lg:grid-cols-[2fr_1fr_1fr_1fr]">
        {([[`Collected, last ${d} days`, rupees([...rev.values()].reduce((t, v) => t + v, 0))], ["Prospects", funnel[0]?.[1] ?? 0], ["Paid", count("paid")], ["Renewals in 60 days", renewals]] as const).map(([k, v]) => (
          <div key={k}><dt className="text-xs text-pine-200">{k}</dt><dd className="font-mono text-2xl font-semibold">{v}</dd></div>
        ))}
      </dl>
      <div className="grid gap-x-10 gap-y-10 md:grid-cols-2">
        <section className={box}><h2 className="text-sm font-semibold">Conversion funnel</h2><p className="text-xs text-gray-500">Prospects that got at least this far, with how many sit at each stage now.</p>
          <ul className="space-y-2 text-sm">{funnel.map(([l, n]) => (
            <li key={l}><div className="flex justify-between gap-3"><span>{l}</span><span className="font-mono">{n} <span className="text-gray-500">({Math.round((n / top) * 100)}%, {count(STAGES.find(([, label]) => label === l)?.[0] ?? "")} now)</span></span></div>
              <div className="mt-1 h-1.5 rounded-full bg-gray-100"><div className="h-full rounded-full bg-pine-600" style={{ width: `${(n / top) * 100}%` }} /></div></li>))}</ul>
        </section>
        <section className={box}><h2 className="text-sm font-semibold">Collected by executive, last {d} days</h2><p className="text-xs text-gray-500">Paid minus refunds, including GST, credited to each listing&apos;s account owner.</p>
          {rev.size ? <table className="w-full text-sm"><tbody>{[...rev].sort((a, b) => b[1] - a[1]).map(([k, v]) => <tr key={k} className="border-b border-gray-100"><td className="py-2">{k}</td><td className="py-2 text-right font-mono">{rupees(v)}</td></tr>)}</tbody></table>
            : <p className="text-sm text-gray-500">No payments in this period.</p>}
        </section>
        <section className={box}><h2 className="text-sm font-semibold">Renewals and losses</h2>
          <p className="text-sm"><span className="font-mono text-xl font-semibold">{renewals}</span> paid plans end in the next 60 days.</p>
          {lost.length ? <ul className="space-y-1 text-sm">{lost.map((x) => <li key={x.lostReason ?? "-"} className="flex justify-between"><span>{x.lostReason ?? "No reason"}</span><span className="font-mono">{x._count}</span></li>)}</ul>
            : <p className="text-sm text-gray-500">No lost prospects.</p>}
        </section>
      </div>
    </main>
  );
}
