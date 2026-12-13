import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import Link from "next/link";
import { Bell, Plus, UploadSimple } from "@phosphor-icons/react/dist/ssr";
import { requireSales } from "@/lib/admin";
import { endOfTodayIst, fmtIst, mine, OPEN, SOURCES, STAGES } from "@/lib/crm";
import { db } from "@/lib/db";
import { addProspect, importCsv } from "./actions";
import Board, { type Card } from "./Board";
export const dynamic = "force-dynamic";

export default async function Pipeline({ searchParams }: { searchParams: Promise<{ msg?: string; exec?: string }> }) {
  const u = await requireSales(), { msg, exec } = await searchParams, now = new Date(), eod = endOfTodayIst();
  // managers can narrow the board to one executive
  const scope = { ...mine(u), ...(u.isAdmin && exec && { assignedToId: Number(exec) }) };
  const include = { destination: true, assignedTo: { select: { name: true, mobile: true } } } as const;
  const [open, closed, today, cats, dests, execs] = await Promise.all([
    db.prospect.findMany({ where: { ...scope, stage: { in: OPEN } }, include, orderBy: [{ followUpAt: { sort: "asc", nulls: "last" } }, { updatedAt: "desc" }] }),
    db.prospect.findMany({ where: { ...scope, stage: { in: ["paid", "lost"] } }, include, orderBy: { updatedAt: "desc" }, take: 30 }),
    // CRM-04: the Today list is every follow-up due by midnight IST, oldest first
    db.prospect.findMany({ where: { ...scope, stage: { in: OPEN }, followUpAt: { lte: eod } }, include, orderBy: { followUpAt: "asc" } }),
    db.category.findMany({ where: { active: true }, orderBy: { name: "asc" } }), db.destination.findMany({ where: { published: true }, orderBy: { name: "asc" } }),
    u.isAdmin ? db.user.findMany({ where: { isSales: true }, orderBy: { name: "asc" } }) : [],
  ]);
  const who = (a: { name: string | null; mobile: string } | null) => (a ? a.name ?? a.mobile : "Unassigned");
  const cards: Card[] = [...open, ...closed].map((p) => ({
    id: p.id, name: p.name, place: p.destination.name, contact: p.contact, mobile: p.mobile, stage: p.stage,
    followUp: p.followUpAt && fmtIst(p.followUpAt), overdue: !!p.followUpAt && p.followUpAt < now, owner: u.isAdmin ? who(p.assignedTo) : null,
  }));

  return (
    <main className="space-y-10">
      <PageHeader title="Pipeline" sub={<>{u.isAdmin ? "Every executive's prospects." : "Your prospects."} {open.length} open.</>}>
        {u.isAdmin && (
          <form className="flex items-center gap-2 text-sm"><label htmlFor="exec" className="text-gray-600">Executive</label>
            <select id="exec" name="exec" defaultValue={exec ?? ""} className="h-10 px-3"><option value="">Everyone</option>{execs.map((e) => <option key={e.id} value={e.id}>{e.name ?? e.mobile}</option>)}</select>
            <button className="btn-ghost h-10 px-3">Show</button></form>
        )}
        <Drawer label="Import" title="Import prospects" icon={<UploadSimple size={16} />}>
          <p className="mb-4 text-gray-600">CSV columns: <code className="font-mono text-xs">name, contact, mobile, category, destination, source</code>. Numbers already in the CRM or already listed are skipped.{u.isAdmin && " Rows are shared out to the executives with the fewest open prospects."}</p>
          <form action={importCsv} className="space-y-4">
            <input name="file" type="file" accept=".csv,text/csv" aria-label="CSV file" className="text-sm" />
            <textarea name="csv" rows={8} aria-label="Or paste rows" placeholder={"or paste rows here\nHotel Shivalik, Ramesh Negi, 9876543210, Hotels, Chopta, referral"} className="input h-auto w-full py-2 font-mono text-xs" />
            <button className="btn-primary h-11 w-full">Import</button>
          </form>
        </Drawer>
        <Drawer label="New prospect" primary icon={<Plus size={16} />}>
          <form action={addProspect} className="grid gap-4 sm:grid-cols-2">
            <div className="field"><label htmlFor="np-name" className="label">Business name</label><input id="np-name" name="name" required maxLength={80} className="input" /></div>
            <div className="field"><label htmlFor="np-contact" className="label">Contact person</label><input id="np-contact" name="contact" maxLength={80} className="input" /></div>
            <div className="field"><label htmlFor="np-mobile" className="label">Mobile</label><input id="np-mobile" name="mobile" required inputMode="numeric" placeholder="10 digits" className="input font-mono" /></div>
            <div className="field"><label htmlFor="np-source" className="label">Source</label><select id="np-source" name="source" className="input capitalize">{SOURCES.filter((x) => x !== "import").map((x) => <option key={x}>{x}</option>)}</select></div>
            <div className="field"><label htmlFor="np-cat" className="label">Category</label><select id="np-cat" name="category" required className="input">{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div className="field"><label htmlFor="np-dest" className="label">Destination</label><select id="np-dest" name="destination" required className="input">{dests.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
            {u.isAdmin && <div className="field sm:col-span-2"><label htmlFor="np-assign" className="label">Assign to</label>
              <select id="np-assign" name="assign" className="input"><option value="">Executive with the fewest open prospects</option>{execs.map((e) => <option key={e.id} value={e.id}>{e.name ?? e.mobile}</option>)}</select></div>}
            <button className="btn-primary h-11 sm:col-span-2">Add prospect</button>
          </form>
        </Drawer>
      </PageHeader>
      {msg && <p className="notice">{msg}</p>}

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight text-pine-900"><Bell size={20} />Today <span className="font-mono text-sm text-gray-500">{today.length}</span></h2>
        {today.length ? (
          <ul className="divide-y divide-gray-200 border-y border-gray-200 text-sm">
            {today.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><Link href={`/sales/p/${p.id}`} className="font-medium hover:underline">{p.name}</Link>
                  <span className="text-gray-500"> · {p.destination.name}{u.isAdmin && ` · ${who(p.assignedTo)}`}</span>
                  {p.followUpNote && <p className="text-gray-600">{p.followUpNote}</p>}</div>
                <div className="flex items-center gap-3">
                  <span className={`text-xs ${p.followUpAt! < now ? "font-medium text-red-700" : "text-gray-600"}`}>{fmtIst(p.followUpAt!)}</span>
                  <a href={`tel:+91${p.mobile}`} className="btn-ghost h-8 px-3 font-mono text-xs">Call {p.mobile}</a>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="border-y border-gray-200 py-4 text-sm text-gray-500">No follow-ups due today. Set a follow-up date on a prospect and it appears here.</p>}
      </section>

      <section className="space-y-3"><h2 className="text-lg font-bold tracking-tight text-pine-900">Board</h2>
        <Board cards={cards} stages={STAGES.map(([k, l]) => [k, l])} />
        <p className="hint">Drag a card to another stage, or use its menu. Paid fills in by itself when a payment is approved. Paid and Lost show the latest 30.</p>
      </section>

    </main>
  );
}
