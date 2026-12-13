import { Plus } from "@phosphor-icons/react/dist/ssr";
import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import { redirect } from "next/navigation";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { KINDS, sourceOk } from "@/lib/alerts";
import { fmtIst, istInput } from "@/lib/crm";
import { db } from "@/lib/db";
import Act from "../Act";
export const dynamic = "force-dynamic";

const back = (msg: string): never => redirect(`/admin/alerts?msg=${encodeURIComponent(msg)}`);

// DEST-10: road closures, yatra status and weather warnings, shown on destination pages between the two times
async function create(fd: FormData) {
  "use server";
  const admin = await requireAdmin("alerts"), s = (k: string) => String(fd.get(k) ?? "").trim();
  const kind = s("kind"), title = s("title").slice(0, 200), titleHi = s("titleHi").slice(0, 200) || null, sourceUrl = s("sourceUrl");
  // "" = all destinations, d:<id> = one destination, r:<id> = every destination in a region (DEST-11)
  const [w, wid] = s("where").split(":"), destinationId = w === "d" ? Number(wid) || -1 : null, regionId = w === "r" ? Number(wid) || -1 : null;
  const startsAt = istInput(s("startsAt")), endsAt = istInput(s("endsAt"));
  if (!(kind in KINDS) || !title || !sourceOk(sourceUrl) || !startsAt || !endsAt || endsAt <= startsAt) back("Pick a type, write the alert, add an http(s) source link and both times (end after start).");
  if (destinationId && !(await db.destination.findUnique({ where: { id: destinationId } }))) back("Unknown destination.");
  if (regionId && !(await db.region.findUnique({ where: { id: regionId } }))) back("Unknown region.");
  const a = await db.travelAlert.create({ data: { kind, title, titleHi, sourceUrl, destinationId, regionId, startsAt: startsAt!, endsAt: endsAt!, createdById: admin.id } });
  await audit(admin.id, "alert.create", `alert:${a.id}`, `${kind} · ${title} · ${fmtIst(startsAt!)}–${fmtIst(endsAt!)} · ${sourceUrl}`);
  back("Alert saved.");
}

async function endNow(fd: FormData) {
  "use server";
  const admin = await requireAdmin("alerts"), id = Number(fd.get("id")), why = reason(fd);
  const a = await db.travelAlert.findUnique({ where: { id } });
  if (!a || !why) return;
  const now = new Date();
  await db.travelAlert.update({ where: { id }, data: { endsAt: now, ...(a.startsAt > now && { startsAt: now }) } }); // a scheduled one is cancelled
  await audit(admin.id, "alert.end", `alert:${id}`, why);
  back("Alert ended.");
}

export default async function Alerts({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin("alerts");
  const { msg } = await searchParams, now = new Date();
  const [list, dests, regions] = await Promise.all([
    db.travelAlert.findMany({ where: { endsAt: { gte: new Date(now.getTime() - 30 * 86400_000) } }, orderBy: { startsAt: "desc" } }),
    db.destination.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.region.findMany({ orderBy: { name: "asc" } }),
  ]);
  const where = (id: number | null) => dests.find((d) => d.id === id)?.name ?? "All destinations";
  return (
    <main className="space-y-8">
      <PageHeader title="Travel alerts" sub={<>Shown as a banner on the destination&apos;s pages and its listings between the two times. Alerts for all destinations also show on the home page.</>}>
        <Drawer label="Add alert" title="New travel alert" primary icon={<Plus size={16} />}>
          <form action={create} className="grid gap-4 sm:grid-cols-2">
        <label className="label">Type<select name="kind" className="input h-10">{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="label">Where<select name="where" className="input h-10"><option value="">All destinations</option>
          {!!regions.length && <optgroup label="Region">{regions.map((r) => <option key={r.id} value={`r:${r.id}`}>{r.name} (all its destinations)</option>)}</optgroup>}
          <optgroup label="Destination">{dests.map((d) => <option key={d.id} value={`d:${d.id}`}>{d.name}</option>)}</optgroup></select></label>
        <label className="label">Source link<input name="sourceUrl" type="url" required placeholder="https://" className="input h-10" /></label>
        <label className="label sm:col-span-2">Alert<input name="title" required maxLength={200} placeholder="Gaurikund road closed near Sonprayag after landslide" className="input h-10" /></label>
        <label className="label sm:col-span-2">Alert in Hindi (optional)<input name="titleHi" maxLength={200} className="input h-10" /></label>
        <div className="grid grid-cols-2 gap-2 sm:col-span-2"><label className="label">From (IST)<input name="startsAt" type="datetime-local" required className="input h-10" /></label><label className="label">Until (IST)<input name="endsAt" type="datetime-local" required className="input h-10" /></label></div>
        <button className="btn-primary h-11 sm:col-span-2">Save alert</button>
      </form>
        </Drawer>
      </PageHeader>
      {msg && <p className="notice">{msg}</p>}


      <div className="overflow-x-auto rounded-[1.25rem] border border-gray-200/80 bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs text-gray-500"><tr className="border-b border-gray-200"><th className="p-3 font-medium">Alert</th><th className="p-3 font-medium">Where</th><th className="p-3 font-medium">When</th><th className="p-3" /></tr></thead>
          <tbody className="divide-y divide-gray-100">
            {list.map((a) => {
              const state = a.startsAt > now ? "Scheduled" : a.endsAt <= now ? "Ended" : "Live";
              return (
                <tr key={a.id} className={state === "Ended" ? "text-gray-400" : ""}>
                  <td className="p-3"><span className="text-xs text-gray-500">{KINDS[a.kind as keyof typeof KINDS]}</span><span className="block font-medium">{a.title}</span>
                    <a href={a.sourceUrl} target="_blank" rel="noopener noreferrer" className="block max-w-[40ch] truncate text-xs text-gray-500 underline">{a.sourceUrl}</a></td>
                  <td className="p-3">{a.regionId ? `${regions.find((r) => r.id === a.regionId)?.name ?? "Region"} (region)` : where(a.destinationId)}</td>
                  <td className="p-3">{fmtIst(a.startsAt)} – {fmtIst(a.endsAt)}<span className={`block text-xs ${state === "Live" ? "text-pine-700" : "text-gray-500"}`}>{state}</span></td>
                  <td className="p-3">{state !== "Ended" && <Act action={endNow} fields={{ id: a.id }} ask="Reason to end" className="bg-red-700">End now</Act>}</td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={4} className="p-4 text-gray-500">No alerts in the last 30 days.</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}
