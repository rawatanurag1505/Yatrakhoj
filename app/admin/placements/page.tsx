import { Plus } from "@phosphor-icons/react/dist/ssr";
import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import Link from "next/link";
import { redirect } from "next/navigation";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { overlapping, scopeOf, SLOTS, type Slot } from "@/lib/placements";
import Act from "../Act";
export const dynamic = "force-dynamic";

const back = (msg: string): never => redirect(`/admin/placements?msg=${encodeURIComponent(msg)}`);
const ist = (v: FormDataEntryValue | null, end = false) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? new Date(`${v}T${end ? "23:59:59.999" : "00:00:00"}+05:30`) : null);
const day = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

// FEAT-05/06: book a slot for a date range, refused once the slot is full for any day in that range
async function create(fd: FormData) {
  "use server";
  const admin = await requireAdmin("placements"), slot = String(fd.get("slot")) as Slot, note = reason(fd);
  const b = await db.business.findFirst({ where: { id: Number(fd.get("businessId")), status: "approved" } });
  const startsAt = ist(fd.get("startsAt")), endsAt = ist(fd.get("endsAt"), true);
  if (!b || !(slot in SLOTS) || !startsAt || !endsAt || endsAt <= startsAt || !note) back("Pick an approved listing, a slot, both dates (end after start) and a note.");
  const scope = scopeOf(slot, b!);
  if ((await overlapping(slot, scope, startsAt!, endsAt!)) >= SLOTS[slot].cap) back(`${SLOTS[slot].label} is full (${SLOTS[slot].cap}) for some of those dates. Choose other dates.`);
  const p = await db.placement.create({ data: { businessId: b!.id, slot, ...scope, startsAt: startsAt!, endsAt: endsAt!, note, createdById: admin.id } });
  await audit(admin.id, "placement.create", `placement:${p.id}`, `${b!.name} · ${slot} · ${day(startsAt!)}–${day(endsAt!)} · ${note}`);
  back(`Booked ${b!.name} in ${SLOTS[slot].label}.`);
}

async function endNow(fd: FormData) {
  "use server";
  const admin = await requireAdmin("placements"), id = Number(fd.get("id")), why = reason(fd);
  if (!why) return;
  const now = new Date(), p = await db.placement.findUnique({ where: { id } });
  if (!p) return;
  await db.placement.update({ where: { id }, data: { endsAt: now, ...(p.startsAt > now && { startsAt: now }) } }); // a not-yet-started one is cancelled
  await audit(admin.id, "placement.end", `placement:${id}`, why);
  back("Placement ended.");
}

export default async function Placements({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin("placements");
  const { msg } = await searchParams, now = new Date(), soon = new Date(now.getTime() + 7 * 86400_000);
  const [list, businesses] = await Promise.all([
    db.placement.findMany({ where: { endsAt: { gte: new Date(now.getTime() - 60 * 86400_000) } }, include: { business: { include: { destination: true, category: true } } }, orderBy: { startsAt: "desc" } }),
    db.business.findMany({ where: { status: "approved" }, include: { destination: true }, orderBy: { name: "asc" } }),
  ]);
  // FEAT-09: impressions and clicks inside each placement's own dates and slot
  const stats = await Promise.all(list.map((p) => db.event.groupBy({
    by: ["type"], _count: true,
    where: { businessId: p.businessId, type: { in: ["placement_impression", "placement_click"] }, props: { contains: `"slot":"${p.slot}"` }, createdAt: { gte: p.startsAt, lte: p.endsAt } },
  })));
  const n = (i: number, t: string) => stats[i].find((x) => x.type === t)?._count ?? 0;
  const ending = list.filter((p) => p.startsAt <= now && p.endsAt >= now && p.endsAt <= soon);

  return (
    <main className="space-y-8">
      <PageHeader title="Placements" sub={<>Paid top positions. Every one shows a Sponsored label. Premium-plan listings also rotate through their category page without a booking.</>}>
        <Drawer label="Book placement" primary icon={<Plus size={16} />}>
          <form action={create} className="grid gap-4 sm:grid-cols-2">
        <label className="label">Listing<select name="businessId" required className="input h-10">{businesses.map((b) => <option key={b.id} value={b.id}>{b.name} · {b.destination.name}</option>)}</select></label>
        <label className="label">Slot<select name="slot" className="input h-10">{Object.entries(SLOTS).map(([k, v]) => <option key={k} value={k}>{v.label} (max {v.cap})</option>)}</select></label>
        <div className="grid grid-cols-2 gap-2"><label className="label">From<input name="startsAt" type="date" required className="input h-10" /></label><label className="label">Until<input name="endsAt" type="date" required className="input h-10" /></label></div>
        <label className="label sm:col-span-2">Note (what was paid, invoice or reason)<input name="reason" required maxLength={300} className="input h-10" /></label>
        <button className="btn-primary h-11 sm:col-span-2">Book placement</button>
        <p className="hint sm:col-span-2">Destination and category slots are on the listing&apos;s own destination and category pages. The search slot shows only when the listing matches what was searched.</p>
      </form>
        </Drawer>
      </PageHeader>
      {msg && <p className="notice">{msg}</p>}
      {ending.length > 0 && <p className="notice">Ending within 7 days: {ending.map((p) => `${p.business.name} (${SLOTS[p.slot as Slot].label}, ${day(p.endsAt)})`).join("; ")}</p>}


      <div className="overflow-x-auto rounded-[1.25rem] border border-gray-200/80 bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs text-gray-500"><tr className="border-b border-gray-200"><th className="p-3 font-medium">Listing</th><th className="p-3 font-medium">Slot</th><th className="p-3 font-medium">Dates</th><th className="p-3 text-right font-medium">Impressions</th><th className="p-3 text-right font-medium">Clicks</th><th className="p-3" /></tr></thead>
          <tbody className="divide-y divide-gray-100">
            {list.map((p, i) => {
              const state = p.startsAt > now ? "Scheduled" : p.endsAt < now ? "Ended" : "Live";
              return (
                <tr key={p.id} className={state === "Ended" ? "text-gray-400" : ""}>
                  <td className="p-3"><Link href={`/business/${p.business.slug}`} className="font-medium hover:underline">{p.business.name}</Link><span className="block text-xs text-gray-500">{p.note}</span></td>
                  <td className="p-3">{SLOTS[p.slot as Slot].label}{p.slot !== "home" && p.slot !== "search" && <span className="block text-xs text-gray-500">{p.business.destination.name}{p.slot === "category" && ` · ${p.business.category.name}`}</span>}</td>
                  <td className="p-3">{day(p.startsAt)} – {day(p.endsAt)}<span className={`block text-xs ${state === "Live" ? "text-pine-700" : "text-gray-500"}`}>{state}</span></td>
                  <td className="p-3 text-right font-mono">{n(i, "placement_impression")}</td>
                  <td className="p-3 text-right font-mono">{n(i, "placement_click")}</td>
                  <td className="p-3">{state !== "Ended" && <Act action={endNow} fields={{ id: p.id }} ask="Reason to end" className="bg-red-700">End now</Act>}</td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={6} className="p-4 text-gray-500">No placements in the last 60 days.</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}
