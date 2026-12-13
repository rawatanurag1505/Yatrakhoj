import PageHeader from "@/components/PageHeader";
import Link from "next/link";
import { requireSales } from "@/lib/admin";
import { db } from "@/lib/db";
import { assignAccount } from "../actions";
export const dynamic = "force-dynamic";

const SITE = process.env.SITE_URL ?? "http://localhost:3000";
const DAY = 86400_000;

// CRM-07: every paid plan ending in the next 60 days (or inside the 7-day grace period), with its account owner
export default async function Renewals() {
  const u = await requireSales(), now = Date.now();
  const [list, execs] = await Promise.all([
    db.business.findMany({
      where: { plan: { not: "free" }, planExpiresAt: { gte: new Date(now - 7 * DAY), lte: new Date(now + 60 * DAY) }, ...(u.isAdmin ? {} : { createdById: u.id }) },
      include: { destination: true, prospect: { select: { id: true } } }, orderBy: { planExpiresAt: "asc" },
    }),
    u.isAdmin ? db.user.findMany({ where: { isSales: true }, orderBy: { name: "asc" } }) : [],
  ]);
  const name = new Map(execs.map((e) => [e.id, e.name ?? e.mobile]));
  return (
    <main className="space-y-6">
      <PageHeader title="Renewals due" sub={<>Paid plans ending in the next 60 days, and lapsed ones still in their 7-day grace period. {list.length} in all.</>}></PageHeader>
      <dl className="flex flex-wrap gap-x-10 gap-y-3">
        {([["Due in 7 days", list.filter((b) => { const d = b.planExpiresAt!.getTime() - now; return d >= 0 && d <= 7 * DAY; }).length], ["Lapsed, in grace", list.filter((b) => b.planExpiresAt!.getTime() < now).length], ...(u.isAdmin ? [["Without an owner", list.filter((b) => !b.createdById).length]] : [])] as [string, number][]).map(([k, n]) => (
          <div key={k}><dt className="text-xs text-gray-500">{k}</dt><dd className={`font-mono text-2xl font-semibold ${n ? "text-orange-700" : "text-pine-900"}`}>{n}</dd></div>
        ))}
      </dl>
      {list.length ? (
        <div className="relative overflow-x-auto border-t-2 border-pine-900">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs text-gray-500"><tr className="border-b border-gray-200"><th className="py-3 pr-4 font-medium">Business</th><th className="py-3 pr-4 font-medium">Plan</th><th className="py-3 pr-4 font-medium">Ends</th><th className="py-3 pr-4 font-medium">Owner</th><th className="py-3 pr-4 font-medium">{u.isAdmin ? "Account owner" : ""}</th></tr></thead>
            <tbody className="divide-y divide-gray-100">
              {list.map((b) => {
                const days = Math.ceil((b.planExpiresAt!.getTime() - now) / DAY), link = `${SITE}/dashboard/${b.id}/billing`;
                return (
                  <tr key={b.id}>
                    <td className="py-3 pr-4">{b.prospect ? <Link href={`/sales/p/${b.prospect.id}`} className="font-medium hover:underline">{b.name}</Link> : <b className="font-medium">{b.name}</b>}<span className="block text-xs text-gray-500">{b.destination.name}</span></td>
                    <td className="py-3 pr-4 capitalize">{b.plan}</td>
                    <td className="py-3 pr-4"><span className={days <= 7 ? "font-medium text-red-700" : ""}>{days < 0 ? `lapsed ${-days}d ago` : days === 0 ? "today" : `in ${days}d`}</span>
                      <span className="block text-xs text-gray-500">{b.planExpiresAt!.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</span></td>
                    <td className="py-3 pr-4"><a href={`tel:${b.phone}`} className="font-mono text-xs text-pine-700 hover:underline">{b.ownerName} · {b.phone}</a>
                      <a href={`https://wa.me/${b.whatsapp}?text=${encodeURIComponent(`Namaste ${b.ownerName}, your YatraKhoj ${b.plan} plan for ${b.name} ends soon. Renew here: ${link}`)}`} target="_blank" rel="noopener" className="btn-ghost mt-1.5 h-8 px-3 text-xs">Send renewal link</a></td>
                    <td className="py-3 pr-4">{u.isAdmin && (
                      <form action={assignAccount} className="flex gap-1"><input type="hidden" name="bid" value={b.id} />
                        <select name="to" aria-label={`Account owner for ${b.name}`} defaultValue={b.createdById ?? ""} className="h-9 px-2 text-xs">
                          {!b.createdById && <option value="">Unassigned</option>}{execs.map((e) => <option key={e.id} value={e.id}>{e.name ?? e.mobile}</option>)}</select>
                        <button className="btn-ghost h-9 px-3 text-xs">Assign</button></form>
                    )}{u.isAdmin && !b.createdById && <span className="text-xs text-red-700">needs an owner</span>}{u.isAdmin && b.createdById && !name.has(b.createdById) && <span className="text-xs text-gray-500">owner isn&apos;t in sales</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="border-y border-gray-200 py-10 text-sm text-gray-500">No renewals due in the next 60 days.</p>}
    </main>
  );
}
