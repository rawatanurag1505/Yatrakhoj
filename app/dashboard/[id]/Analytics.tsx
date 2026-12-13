import { customRange } from "@/lib/analytics";
import Link from "next/link";
import { ArrowDown, ArrowUp, DownloadSimple, LockSimple } from "@phosphor-icons/react/dist/ssr";
import { PERIODS, range, summary, type Period } from "@/lib/analytics";
import { benchmarkConfig, benchmarks, fmtRate as pc, gapText, type Row } from "@/lib/benchmarks";


// DASH-02 counts for every plan; ANL-05/07 (trend, previous-period change, lead sources, CSV) are Premium (ANL-08)
export default async function Analytics({ b, period, advanced, from, to }: { from?: string; to?: string; b: { id: number; categoryId: number; destinationId: number; plan: string; planExpiresAt: Date | null }; period: Period; advanced: boolean }) {
  const cfg = advanced ? await benchmarkConfig() : null;
  const custom = customRange(from, to), query = custom ? `from=${custom.from}&to=${custom.to}` : `p=${period}`;
  const [{ cur, days, cards, enq, trend, sources }, bench] = await Promise.all([summary(b.id, period, advanced, custom), cfg ? benchmarks(b, range(PERIODS[period]), range(PERIODS[period], PERIODS[period]), cfg) : []]);

  return (
    <section id="analytics" className="scroll-mt-24 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="mr-auto"><h2 className="text-xl font-semibold tracking-tight">Performance</h2><p className="text-xs text-gray-500">Unique per visitor per day. Your own team&apos;s visits aren&apos;t counted.</p></div>
        {advanced && <div className="flex gap-2">
          <a href={`/dashboard/${b.id}/analytics.csv?${query}`} className="btn-ghost h-10 px-4"><DownloadSimple size={16} />Export CSV</a>
          <a href={`/dashboard/${b.id}/analytics.pdf?${query}`} className="btn-ghost h-10 px-4"><DownloadSimple size={16} />PDF</a>
        </div>}
        <nav aria-label="Period" className="flex rounded-full border border-gray-200 bg-white p-1 text-sm">
          {(Object.keys(PERIODS) as Period[]).map((k) => (
            <Link key={k} href={`?p=${k}#analytics`} scroll={false} aria-current={!custom && k === period ? "page" : undefined}
              className={`rounded-full px-3 py-1 ${!custom && k === period ? "bg-ink text-white" : "text-gray-600 hover:text-ink"}`}>{k === "today" ? "Today" : k.replace("d", " days")}</Link>
          ))}
        </nav>
        <form action="#analytics" className="flex flex-wrap items-center gap-2 text-sm">
          <input type="date" name="af" required defaultValue={custom?.from} aria-label="From date" className="input h-9 w-auto" />
          <input type="date" name="at" required defaultValue={custom?.to} aria-label="To date" className="input h-9 w-auto" />
          <button className="btn-ghost h-9 px-3">Show dates</button></form>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map(([label, n, before]) => (
          <div key={label} className="rounded-[1.25rem] border border-gray-200/80 bg-white p-4">
            <dt className="text-xs text-gray-500">{label}</dt>
            <dd className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-mono text-2xl font-semibold tracking-tight">{n.toLocaleString("en-IN")}</span>
              {advanced && <Change n={n} before={before} />}
            </dd>
          </div>
        ))}
        <div className="rounded-[1.25rem] border border-gray-200/80 bg-white p-4">
          <dt className="text-xs text-gray-500">Plan</dt>
          <dd className="mt-1 text-sm"><span className="font-semibold capitalize">{b.plan}</span>{b.planExpiresAt && <span className="block text-xs text-gray-500">until {b.planExpiresAt.toLocaleDateString("en-IN")}</span>}</dd>
        </div>
      </dl>

      {advanced ? (
        <>
        <div className="grid gap-3 lg:grid-cols-[2fr_1fr]">
          <Trend rows={trend} from={range(Math.max(days, 7)).from} to={cur.to} />
          <div className="space-y-3 rounded-[1.25rem] border border-gray-200/80 bg-white p-5">
            <h3 className="text-sm font-semibold">Where enquiries came from</h3>
            {sources.length ? <ul className="space-y-2 text-sm">{sources.map((s) => (
              <li key={s[0]}><div className="flex justify-between"><span className="capitalize">{s[0]}</span><span className="font-mono">{s[1]}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-gray-100"><div className="h-full rounded-full bg-pine-600" style={{ width: `${(s[1] / enq) * 100}%` }} /></div></li>
            ))}</ul> : <p className="text-sm text-gray-500">No enquiries in this period.</p>}
          </div>
        </div>
        <Benchmarks rows={bench} minPeers={cfg!.minPeers} />
        </>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.25rem] border border-dashed border-gray-300 p-5">
          <p className="flex items-center gap-2 text-sm text-gray-600"><LockSimple size={18} className="shrink-0 text-gray-400" />Daily trends, change against the previous period, lead sources and CSV and PDF export come with the Premium plan.</p>
          <Link href={`/dashboard/${b.id}/billing`} className="btn-primary h-9">Upgrade</Link>
        </div>
      )}
    </section>
  );
}

export function Change({ n, before }: { n: number; before: number }) {
  if (!before) return n ? <span className="text-xs text-gray-500">new</span> : null;
  const pct = Math.round(((n - before) / before) * 100);
  if (!pct) return <span className="text-xs text-gray-500">same</span>;
  const I = pct > 0 ? ArrowUp : ArrowDown;
  return <span className="flex items-center gap-0.5 text-xs text-gray-600" title={`${before} in the previous period`}><I size={12} className={pct > 0 ? "text-pine-600" : "text-gray-500"} />{Math.abs(pct)}%</span>;
}

// Single series, so no legend: the title names it. Each day is a hover target the full chart height (native tooltip),
// with a table view for screen readers and anyone who wants the numbers.
function Trend({ rows, from, to }: { rows: [string, number][]; from: string; to: string }) {
  const m = new Map(rows), daysList: string[] = [];
  for (let d = new Date(from + "T00:00:00Z"); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) daysList.push(d.toISOString().slice(0, 10));
  const max = Math.max(1, ...daysList.map((d) => m.get(d) ?? 0)), W = 600, H = 160, gap = 2, bw = W / daysList.length;
  const fmt = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <figure className="space-y-3 rounded-[1.25rem] border border-gray-200/80 bg-white p-5">
      <figcaption className="flex items-baseline justify-between"><span className="text-sm font-semibold">Profile views per day</span><span className="font-mono text-xs text-gray-500">peak {max}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="w-full" role="img" aria-label={`Profile views per day from ${fmt(from)} to ${fmt(to)}`}>
        <line x1="0" x2={W} y1={H} y2={H} stroke="var(--color-gray-200)" />
        {daysList.map((d, i) => {
          const v = m.get(d) ?? 0, h = v ? Math.max(3, (v / max) * (H - 8)) : 0, x = i * bw + gap / 2, w = Math.max(1, bw - gap);
          return (
            <g key={d} className="group">
              <title>{`${fmt(d)}: ${v} view${v === 1 ? "" : "s"}`}</title>
              <rect x={i * bw} y="0" width={bw} height={H} fill="transparent" className="group-hover:fill-gray-100" />
              {h > 0 && <path d={`M${x},${H} V${H - h + Math.min(4, w / 2)} q0,-${Math.min(4, w / 2)} ${Math.min(4, w / 2)},-${Math.min(4, w / 2)} H${x + w - Math.min(4, w / 2)} q${Math.min(4, w / 2)},0 ${Math.min(4, w / 2)},${Math.min(4, w / 2)} V${H} Z`} fill="var(--color-pine-600)" />}
            </g>
          );
        })}
        <text x="0" y={H + 14} className="fill-gray-500 font-mono text-[10px]">{fmt(from)}</text>
        <text x={W} y={H + 14} textAnchor="end" className="fill-gray-500 font-mono text-[10px]">{fmt(to)}</text>
      </svg>
      <details className="text-xs text-gray-500"><summary className="cursor-pointer">Show as table</summary>
        <table className="mt-2 w-full"><tbody>{daysList.map((d) => <tr key={d} className="border-b border-gray-100"><td className="py-1">{fmt(d)}</td><td className="text-right font-mono">{m.get(d) ?? 0}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}

// ANL-06: your rates against the median of similar listings. Peers are never named.
const VERDICT = { above: "text-pine-700", "in line": "text-gray-600", below: "text-amber-700" } as const;
function Benchmarks({ rows, minPeers }: { rows: Row[]; minPeers: number }) {
  return (
    <div className="space-y-3 rounded-[1.25rem] border border-gray-200/80 bg-white p-5">
      <div><h3 className="text-sm font-semibold">How you compare with similar listings</h3>
        <p className="text-xs text-gray-500">Your category, same period: against your own destination when at least {minPeers} similar listings there have enough traffic, otherwise against all destinations. No listing is ever named.</p></div>
      <table className="w-full text-sm"><thead><tr className="text-left text-xs text-gray-500"><th className="py-1 font-normal">Rate</th><th className="font-normal">You</th><th className="font-normal">Similar (median)</th><th className="font-normal">Result</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.key} className="border-t border-gray-100">
            <td className="py-2">{r.label}</td>
            <td className="font-mono">{r.you === null ? "not enough data" : pc(r.you)}</td>
            <td className="font-mono">{r.median === null ? "-" : pc(r.median)}</td>
            <td className={r.verdict ? VERDICT[r.verdict] : "text-gray-400"}>{r.verdict ? <>{r.verdict}, ahead of {r.ahead}%<span className="block text-xs text-gray-500">{r.where}, {r.peers} similar listings. {gapText(r)}</span></> : r.you === null ? "" : "not enough similar listings yet"}</td>
          </tr>))}</tbody></table>
    </div>
  );
}
