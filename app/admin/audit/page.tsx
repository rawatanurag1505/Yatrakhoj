import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";

// ADM-09: filter by who (actor mobile), what (action prefix) and which record (e.g. business:5)
export default async function Audit({ searchParams }: { searchParams: Promise<{ actor?: string; action?: string; target?: string }> }) {
  await requireAdmin("super");
  const sp = await searchParams, actor = (sp.actor ?? "").trim(), action = (sp.action ?? "").trim(), target = (sp.target ?? "").trim();
  const actorIds = actor ? (await db.user.findMany({ where: { mobile: { contains: actor } }, select: { id: true } })).map((u) => u.id) : undefined;
  const rows = await db.auditLog.findMany({
    where: { ...(actorIds && { actorId: { in: actorIds } }), ...(action && { action: { startsWith: action } }), ...(target && { target }) },
    orderBy: { createdAt: "desc" }, take: 200, // ponytail: latest 200; add paging/CSV export (ADM-10) when needed
  });
  const who = new Map((await db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.actorId))] } }, select: { id: true, mobile: true } })).map((u) => [u.id, u.mobile]));
  const i = "h-9 px-3 text-sm";
  return (
    <main className="space-y-3">
      <h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.03em]">Audit log</h1>
      <form className="flex flex-wrap gap-2">
        <input name="actor" defaultValue={actor} aria-label="Admin mobile" placeholder="Admin mobile" className={i} />
        <input name="action" defaultValue={action} aria-label="Action" placeholder="Action, e.g. business. or user.block" className={i} />
        <input name="target" defaultValue={target} aria-label="Record" placeholder="Record, e.g. business:5" className={i} />
        <button className="btn h-9 bg-gray-900 px-4 text-white">Filter</button>
      </form>
      <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead><tr className="border-b text-left text-gray-600"><th className="py-2">When</th><th>Who</th><th>Action</th><th>Record</th><th>Detail</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b">
              <td className="py-2 whitespace-nowrap">{r.createdAt.toLocaleString("en-IN")}</td><td className="tabular-nums">{who.get(r.actorId) ?? r.actorId}</td>
              <td className="font-mono text-xs">{r.action}</td><td className="font-mono text-xs">{r.target}</td><td>{r.detail ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {!rows.length && <p className="text-sm text-gray-500">Nothing logged{actor || action || target ? " for these filters" : " yet"}.</p>}
    </main>
  );
}
