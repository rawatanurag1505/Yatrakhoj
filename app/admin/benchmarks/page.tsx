import Section from "@/components/Section";
import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import { redirect } from "next/navigation";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { benchmarkConfig, DEFAULTS, FLOOR_PEERS } from "@/lib/benchmarks";
import { db } from "@/lib/db";
import Act from "../Act";
export const dynamic = "force-dynamic";
export const metadata = { title: "Benchmarks" };

const back = (m: string) => redirect(`/admin/benchmarks?msg=${encodeURIComponent(m)}`);

// ANL-06: the thresholds behind every comparison owners see. Lowering them shows comparisons built on fewer or thinner peers,
// so peers have a hard floor and every change needs a reason and is audit-logged.
async function save(f: FormData) {
  "use server";
  const admin = await requireAdmin("benchmarks"), why = reason(f), n = (k: string) => Number(f.get(k));
  const [minPeers, minBase, bandPct] = [n("minPeers"), n("minBase"), n("bandPct")];
  if (!why) return back("A reason is required.");
  if (!Number.isInteger(minPeers) || minPeers < FLOOR_PEERS || minPeers > 100) return back(`Peers must be a whole number from ${FLOOR_PEERS} to 100.`);
  if (!Number.isInteger(minBase) || minBase < 1 || minBase > 10000) return back("Traffic floor must be a whole number from 1 to 10000.");
  if (!(bandPct >= 0 && bandPct <= 50)) return back("In-line band must be from 0 to 50 percent.");
  const before = await benchmarkConfig();
  const set = (key: string, value: number) => db.setting.upsert({ where: { key: `benchmark.${key}` }, update: { value: String(value) }, create: { key: `benchmark.${key}`, value: String(value) } });
  await db.$transaction([set("minPeers", minPeers), set("minBase", minBase), set("bandPct", bandPct)]);
  await audit(admin.id, "benchmark.settings", "setting:benchmark", `peers ${before.minPeers}->${minPeers}, traffic ${before.minBase}->${minBase}, band ${before.band * 100}->${bandPct}%: ${why}`);
  back("Saved. Dashboards, PDFs and emails use the new values from now on.");
}

export default async function Benchmarks({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin("benchmarks");
  const [{ msg }, cfg] = await Promise.all([searchParams, benchmarkConfig()]);
  const rows = [
    { id: "minPeers", label: "Similar listings needed", hint: "Fewer than this and no comparison is shown.", value: cfg.minPeers, def: DEFAULTS.minPeers, unit: "", input: { min: FLOOR_PEERS, max: 100 } },
    { id: "minBase", label: "Traffic each needs", hint: "Views or impressions behind a rate.", value: cfg.minBase, def: DEFAULTS.minBase, unit: "", input: { min: 1, max: 10000 } },
    { id: "bandPct", label: "“In line” band (%)", hint: "Within this of the median counts as in line.", value: cfg.band * 100, def: DEFAULTS.band * 100, unit: "%", input: { min: 0, max: 50, step: "any" } },
  ];
  // one row is edited or reset at a time, but `save` takes all three, so the other two are sent unchanged
  const current = Object.fromEntries(rows.map((r) => [r.id, r.value]));
  return (
    <div className="space-y-6">
      <PageHeader title="Benchmark thresholds" sub={<>Control when an owner sees how they compare with similar listings. Higher numbers mean fewer comparisons but harder to trace to any one business; peers can never go below {FLOOR_PEERS}.</>} />
      {msg && <p role="status" className="notice">{msg}</p>}
      <Section title="In use now" sub="Removing your own value puts the default back. A threshold itself can't be deleted: every comparison needs one.">
        {rows.map((r) => (
          <div key={r.id} className="grid items-start gap-x-6 gap-y-3 py-4 md:grid-cols-[minmax(0,1fr)_8rem_20rem]">
            <div><p className="font-semibold text-gray-900">{r.label}</p><p className="text-gray-600">{r.hint}</p></div>
            <p className="md:text-right"><span className="font-mono text-2xl font-semibold text-pine-900">{r.value}{r.unit}</span><span className="block text-xs text-gray-500">{r.value === r.def ? "Default" : `Default ${r.def}${r.unit}`}</span></p>
            <div className="flex flex-wrap items-start gap-2 md:justify-end">
              <Drawer label="Edit" title={r.label} ariaLabel={`Edit ${r.label}`}>
                <form action={save} className="space-y-4">
                  {rows.filter((o) => o.id !== r.id).map((o) => <input key={o.id} type="hidden" name={o.id} value={o.value} />)}
                  <label className="label">{r.label}<input name={r.id} type="number" {...r.input} defaultValue={r.value} required className="input" /></label>
                  <p className="hint">{r.hint} Default {r.def}{r.unit}.</p>
                  <label className="label">Reason for the change<input name="reason" required maxLength={300} className="input" /></label>
                  <button className="btn-primary h-11 w-full">Save</button>
                </form>
              </Drawer>
              {r.value === r.def
                ? <button type="button" disabled title="Already the default" className="btn h-10 cursor-not-allowed border border-gray-200 px-3.5 text-sm text-gray-400">Remove</button>
                : <Act action={save} fields={{ ...current, [r.id]: r.def }} ask="Reason to remove" tone="danger">Remove</Act>}
            </div>
          </div>
        ))}
      </Section>
    </div>
  );
}
