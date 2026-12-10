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
  return (
    <div className="space-y-6">
      <div><h1 className="text-pine-800 text-2xl font-extrabold tracking-[-0.03em]">Benchmark thresholds</h1>
        <p className="max-w-[65ch] text-sm text-gray-600">Control when an owner sees how they compare with similar listings. Higher numbers mean fewer comparisons but harder to trace to any one business; peers can never go below {FLOOR_PEERS}.</p></div>
      {msg && <p role="status" className="notice">{msg}</p>}
      <form action={save} className="panel grid max-w-2xl gap-4 p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="field"><label className="label" htmlFor="minPeers">Similar listings needed</label><input id="minPeers" name="minPeers" type="number" min={FLOOR_PEERS} max={100} defaultValue={cfg.minPeers} required className="input" /><p className="hint">Default {DEFAULTS.minPeers}</p></div>
          <div className="field"><label className="label" htmlFor="minBase">Traffic each needs</label><input id="minBase" name="minBase" type="number" min={1} max={10000} defaultValue={cfg.minBase} required className="input" /><p className="hint">Views or impressions behind a rate. Default {DEFAULTS.minBase}</p></div>
          <div className="field"><label className="label" htmlFor="bandPct">&ldquo;In line&rdquo; band (%)</label><input id="bandPct" name="bandPct" type="number" min={0} max={50} step="any" defaultValue={cfg.band * 100} required className="input" /><p className="hint">Within this of the median. Default {DEFAULTS.band * 100}</p></div>
        </div>
        <div className="field"><label className="label" htmlFor="reason">Reason for the change</label><input id="reason" name="reason" required maxLength={300} className="input" /></div>
        <button className="btn-primary h-10 w-fit">Save thresholds</button>
      </form>
    </div>
  );
}
