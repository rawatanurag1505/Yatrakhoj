import { SlidersHorizontal } from "@phosphor-icons/react/dist/ssr";
import Section from "@/components/Section";
import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import { redirect } from "next/navigation";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { benchmarkConfig, DEFAULTS, FLOOR_PEERS } from "@/lib/benchmarks";
import { db } from "@/lib/db";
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
  return (
    <div className="space-y-6">
      <PageHeader title="Benchmark thresholds" sub={<>Control when an owner sees how they compare with similar listings. Higher numbers mean fewer comparisons but harder to trace to any one business; peers can never go below {FLOOR_PEERS}.</>}>
        <Drawer label="Change thresholds" primary icon={<SlidersHorizontal size={16} />}>
          <form action={save} className="space-y-4">
            {rows.map((r) => <label key={r.id} className="label">{r.label}<input name={r.id} type="number" {...r.input} defaultValue={r.value} required className="input" /></label>)}
            <label className="label">Reason for the change<input name="reason" required maxLength={300} className="input" /></label>
            <button className="btn-primary h-11 w-full">Save thresholds</button>
          </form>
        </Drawer>
      </PageHeader>
      {msg && <p role="status" className="notice">{msg}</p>}
      <Section title="In use now">
        {rows.map((r) => (
          <div key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-4">
            <div><p className="font-semibold text-gray-900">{r.label}</p><p className="text-gray-600">{r.hint}</p></div>
            <p className="text-right"><span className="font-mono text-2xl font-semibold text-pine-900">{r.value}{r.unit}</span><span className="block text-xs text-gray-500">Default {r.def}{r.unit}</span></p>
          </div>
        ))}
      </Section>
    </div>
  );
}
