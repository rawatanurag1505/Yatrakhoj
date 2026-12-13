import StatusPill from "@/components/StatusPill";
import Section from "@/components/Section";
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
    <main className="space-y-6">
      <PageHeader title="Travel alerts" sub={<>Shown as a banner on the destination&apos;s pages and its listings between the two times. Alerts for all destinations also show on the home page.</>}>
        <Drawer label="Add alert" title="New travel alert" primary icon={<Plus size={16} />}>
          <form action={create} className="grid gap-4 sm:grid-cols-2">
            <label className="label">Type<select name="kind" className="input">{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="label">Where<select name="where" className="input"><option value="">All destinations</option>
              {!!regions.length && <optgroup label="Region">{regions.map((r) => <option key={r.id} value={`r:${r.id}`}>{r.name} (all its destinations)</option>)}</optgroup>}
              <optgroup label="Destination">{dests.map((d) => <option key={d.id} value={`d:${d.id}`}>{d.name}</option>)}</optgroup></select></label>
            <label className="label sm:col-span-2">Source link<input name="sourceUrl" type="url" required placeholder="https://" className="input" /></label>
            <label className="label sm:col-span-2">Alert<input name="title" required maxLength={200} placeholder="Gaurikund road closed near Sonprayag after landslide" className="input" /></label>
            <label className="label sm:col-span-2">Alert in Hindi (optional)<input name="titleHi" maxLength={200} className="input" /></label>
            <label className="label">From (IST)<input name="startsAt" type="datetime-local" required className="input" /></label>
            <label className="label">Until (IST)<input name="endsAt" type="datetime-local" required className="input" /></label>
            <button className="btn-primary h-11 sm:col-span-2">Save alert</button>
          </form>
        </Drawer>
      </PageHeader>
      {msg && <p role="status" className="notice">{msg}</p>}
      <Section title="Alerts" count={list.length} empty="No alerts in the last 30 days. Add one when a road closes or the weather turns.">
        {list.map((a) => {
          const state = a.startsAt > now ? "scheduled" : a.endsAt <= now ? "ended" : "live";
          return (
            <div key={a.id} className="grid items-start gap-x-4 gap-y-2 py-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_auto]">
              <div className="min-w-0"><p className="flex flex-wrap items-center gap-2 text-xs text-gray-500">{KINDS[a.kind as keyof typeof KINDS]}<StatusPill status={state} /></p>
                <p className={`font-semibold break-words ${state === "ended" ? "text-gray-500" : "text-gray-900"}`}>{a.title}</p>
                <a href={a.sourceUrl} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-gray-500 underline">{a.sourceUrl}</a></div>
              <div><p className="text-gray-700">{a.regionId ? `${regions.find((r) => r.id === a.regionId)?.name ?? "Region"} (region)` : where(a.destinationId)}</p>
                <p className="font-mono text-xs text-gray-500">{fmtIst(a.startsAt)} – {fmtIst(a.endsAt)}</p></div>
              <div className="md:justify-self-end">{state !== "ended" && <Act action={endNow} fields={{ id: a.id }} ask="Reason to end" tone="danger">End now</Act>}</div>
            </div>
          );
        })}
      </Section>
    </main>
  );
}
