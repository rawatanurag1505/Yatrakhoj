import Section from "@/components/Section";
import PageHeader from "@/components/PageHeader";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";

// ADM-09: filter by who (actor mobile), what (action prefix) and which record (e.g. business:5)
export default async function Audit({ searchParams }: { searchParams: Promise<{ actor?: string; action?: string; target?: string }> }) {
  await requireAdmin("super");
  const sp = await searchParams, actor = (sp.actor ?? "").trim(), action = (sp.action ?? "").trim(), target = (sp.target ?? "").trim();
  const actorIds = actor ? (await db.user.findMany({ where: { mobile: { contains: actor, mode: "insensitive" } }, select: { id: true } })).map((u) => u.id) : undefined;
  const rows = await db.auditLog.findMany({
    where: { ...(actorIds && { actorId: { in: actorIds } }), ...(action && { action: { startsWith: action } }), ...(target && { target }) },
    orderBy: { createdAt: "desc" }, take: 200, // ponytail: latest 200; add paging/CSV export (ADM-10) when needed
  });
  const who = new Map((await db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.actorId))] } }, select: { id: true, mobile: true } })).map((u) => [u.id, u.mobile]));
  const filtered = !!(actor || action || target);
  return (
    <main className="space-y-6">
      <PageHeader title="Audit log" sub="Every admin change, with who made it and why. The latest 200 are shown.">
        {filtered && <Link href="/admin/audit" className="btn-ghost h-10 px-4">Clear filters</Link>}
      </PageHeader>
      <form className="grid gap-2 sm:grid-cols-[1fr_1.3fr_1fr_auto]">
        <input name="actor" defaultValue={actor} aria-label="Admin mobile" placeholder="Admin mobile" className="input h-10" />
        <input name="action" defaultValue={action} aria-label="Action" placeholder="Action, e.g. user.block" className="input h-10" />
        <input name="target" defaultValue={target} aria-label="Record" placeholder="Record, e.g. business:5" className="input h-10" />
        <button className="btn-ghost h-10 px-5">Filter</button>
      </form>
      <Section title="Entries" count={rows.length} empty={filtered ? "Nothing logged for these filters." : "Nothing logged yet."}>
        {rows.map((r) => (
          <div key={r.id} className="grid gap-x-4 gap-y-1 py-2.5 md:grid-cols-[13rem_7rem_minmax(0,1fr)_minmax(0,1.2fr)]">
            <time className="font-mono text-xs text-gray-500">{r.createdAt.toLocaleString("en-IN")}</time>
            <span className="font-mono text-xs text-gray-700">{who.get(r.actorId) ?? r.actorId}</span>
            <p className="min-w-0 font-mono text-xs break-all"><span className="font-semibold text-pine-900">{r.action}</span> <span className="text-gray-500">{r.target}</span></p>
            <p className="min-w-0 break-words text-gray-700">{r.detail}</p>
          </div>
        ))}
      </Section>
    </main>
  );
}
