import Section from "@/components/Section";
import PageHeader from "@/components/PageHeader";
import { redirect } from "next/navigation";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { parseFilters, searchBusinesses } from "@/lib/search";
import { placedIds } from "@/lib/placements";
import { compareRecommended, DEFAULT_CONFIG, engagementFor, FACTORS, rankInclude, rankingConfig, resetRankingConfig, scoreAll, writeRankingConfig, type Factor, type RankingConfig } from "@/lib/ranking";
import Act from "../Act";
import WeightTotal from "./WeightTotal";
export const dynamic = "force-dynamic";
export const metadata = { title: "Ranking" };

const back = (m: string): never => redirect(`/admin/ranking?msg=${encodeURIComponent(m)}`);

const LABELS: Record<Factor, string> = { relevance: "Search relevance", destination: "Destination match", quality: "Listing quality", reviews: "Review score", engagement: "Engagement", availability: "Availability" };
const HINTS: Record<Factor, string> = {
  relevance: "How well name, category, destination, services and description match the query.",
  destination: "Primary destination, service areas and distance from the visitor or destination centre.",
  quality: "Profile completeness (80%) and freshness of traveller-facing details (20%).",
  reviews: "Bayesian confidence-adjusted rating, normalised to 0–100.",
  engagement: "Unique saves and WhatsApp/call clicks from distinct visitors in the rolling window.",
  availability: "Closed = 0, open now = 100, hours unknown = 70, closed now = 40. With travel dates: closed then = 0, partly = 40, hours unknown = 70, open = 100.",
};

const n = (f: FormData, k: string) => Number(f.get(k));
const whole = (v: number, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;

// Returns the submitted config or a human-readable error. Weights must add up to 100 so the displayed numbers mean what they say.
function readForm(f: FormData): RankingConfig | string {
  const weights = {} as Record<Factor, number>;
  let sum = 0;
  for (const k of FACTORS) {
    const v = n(f, `w_${k}`);
    if (!Number.isFinite(v) || v < 0 || v > 100) return `${LABELS[k]} weight must be from 0 to 100.`;
    weights[k] = v; sum += v;
  }
  if (Math.abs(sum - 100) > 0.01) return `Weights must add up to 100 (currently ${Math.round(sum * 100) / 100}).`;
  const priorCount = n(f, "priorCount"), priorMean = n(f, "priorMean");
  if (!whole(priorCount, 0, 1000)) return "Prior review count must be a whole number from 0 to 1000.";
  if (!Number.isFinite(priorMean) || priorMean < 1 || priorMean > 5) return "Prior rating must be from 1 to 5.";
  const windowDays = n(f, "windowDays"), scale = n(f, "scale");
  if (!whole(windowDays, 1, 3650)) return "Engagement window must be a whole number of days from 1 to 3650.";
  if (!Number.isFinite(scale) || scale < 0.01 || scale > 100000) return "Engagement scale must be from 0.01 to 100000.";
  const newDays = n(f, "newDays"), maxBoost = n(f, "maxBoost");
  if (!whole(newDays, 0, 3650)) return "New-listing window must be a whole number of days from 0 to 3650.";
  if (!Number.isFinite(maxBoost) || maxBoost < 0 || maxBoost > 100) return "New-listing boost must be from 0 to 100.";
  const fullDays = n(f, "fullDays"), staleDays = n(f, "staleDays"), floor = n(f, "floor");
  if (!whole(fullDays, 0, 3650)) return "Freshness full-credit days must be a whole number from 0 to 3650.";
  if (!whole(staleDays, 1, 3650) || staleDays <= fullDays) return "Freshness stale days must be a whole number greater than the full-credit days.";
  if (!Number.isFinite(floor) || floor < 0 || floor > 100) return "Freshness floor must be from 0 to 100.";
  return {
    weights,
    bayes: { priorCount, priorMean },
    engagement: { windowDays, scale },
    newListing: { days: newDays, maxBoost },
    freshness: { fullDays, staleDays, floor },
  };
}

const weightText = (c: RankingConfig) => FACTORS.map((k) => `${k} ${c.weights[k]}`).join(", ");
const configText = (c: RankingConfig) =>
  `weights [${weightText(c)}]; prior ${c.bayes.priorCount}/${c.bayes.priorMean}; engagement ${c.engagement.windowDays}d K=${c.engagement.scale}; new listing ${c.newListing.days}d +${c.newListing.maxBoost}; freshness ${c.freshness.fullDays}/${c.freshness.staleDays}d floor ${c.freshness.floor}`;

async function save(fd: FormData) {
  "use server";
  const admin = await requireAdmin("ranking"), why = reason(fd);
  if (!why) return back("A reason is required.");
  const parsed = readForm(fd);
  if (typeof parsed === "string") return back(parsed);
  const before = await rankingConfig();
  await writeRankingConfig(parsed);
  await audit(admin.id, "ranking.settings", "setting:ranking", `${configText(before)} -> ${configText(parsed)}: ${why}`);
  back("Saved. New searches and listing pages use the new ranking from now on.");
}

async function reset(fd: FormData) {
  "use server";
  const admin = await requireAdmin("ranking"), why = reason(fd);
  if (!why) return back("A reason is required.");
  await resetRankingConfig();
  await audit(admin.id, "ranking.reset", "setting:ranking", `Reset to recommended defaults: ${why}`);
  back("Reset to the recommended defaults.");
}

type SP = { msg?: string; pdest?: string; pcat?: string; pq?: string; preview?: string };
const fmt = (v: number) => v.toFixed(1);

export default async function Ranking({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin("ranking");
  const sp = await searchParams, cfg = await rankingConfig();
  const [dests, cats] = await Promise.all([
    db.destination.findMany({ where: { published: true }, orderBy: { name: "asc" }, select: { slug: true, name: true } }),
    db.category.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { slug: true, name: true } }),
  ]);

  // Preview uses the saved configuration, with the same search prefilter and context the public search uses.
  let preview: { name: string; slug: string; destination: string; score: ReturnType<typeof scoreAll>[number]["score"] }[] = [];
  if (sp.preview || sp.pdest || sp.pcat || sp.pq) {
    const f = parseFilters({ q: sp.pq, dest: sp.pdest, cat: sp.pcat, sort: "relevance" });
    const [dest, cat] = await Promise.all([
      f.dest ? db.destination.findUnique({ where: { slug: f.dest }, select: { id: true, slug: true, lat: true, lng: true } }) : null,
      f.cat ? db.category.findUnique({ where: { slug: f.cat }, select: { id: true } }) : null,
    ]);
    // RANK-01: paid placements are shown separately and never enter organic scoring
    const exclude = new Set<number>();
    if (f.q) for (const id of await placedIds("search")) exclude.add(id);
    if (dest) for (const id of await placedIds("destination", { destinationId: dest.id })) exclude.add(id);
    if (dest && cat) for (const id of await placedIds("category", { destinationId: dest.id, categoryId: cat.id })) exclude.add(id);
    const items = await searchBusinesses(f, rankInclude, { exclude: [...exclude] });
    const now = new Date(), eng = await engagementFor(items.map((b) => b.id), cfg, now);
    const ctx = { query: f.q, destination: dest ? { id: dest.id, slug: dest.slug, lat: dest.lat, lng: dest.lng } : null };
    preview = scoreAll(items, ctx, { cfg, now, engagement: eng, applyNewListingBoost: true }).sort(compareRecommended).slice(0, 10)
      .map(({ item, score }) => ({ name: item.name, slug: item.slug, destination: item.destination.name, score }));
  }

  const rows: [string, string, number, string, { min: number; max: number; step?: string }][] = [
    ["priorCount", "Prior review count", cfg.bayes.priorCount, "How many reviews a new listing is treated as having at the prior rating.", { min: 0, max: 1000, step: "1" }],
    ["priorMean", "Prior rating", cfg.bayes.priorMean, "The rating a listing with no reviews starts from (1–5).", { min: 1, max: 5, step: "0.1" }],
    ["windowDays", "Engagement window (days)", cfg.engagement.windowDays, "Saves and contact clicks older than this are ignored.", { min: 1, max: 3650, step: "1" }],
    ["scale", "Engagement scale (K)", cfg.engagement.scale, "Score reaches 63% at K actions and approaches 100 as actions grow.", { min: 0.01, max: 100000, step: "any" }],
    ["newDays", "New-listing window (days)", cfg.newListing.days, "0 switches the introductory boost off.", { min: 0, max: 3650, step: "1" }],
    ["maxBoost", "New-listing max boost", cfg.newListing.maxBoost, "Points added on approval, decaying to 0 by the end of the window.", { min: 0, max: 100, step: "any" }],
    ["fullDays", "Freshness full-credit days", cfg.freshness.fullDays, "Details updated within this many days get full freshness points.", { min: 0, max: 3650, step: "1" }],
    ["staleDays", "Freshness stale days", cfg.freshness.staleDays, "After this many days freshness sits at the floor.", { min: 1, max: 3650, step: "1" }],
    ["floor", "Freshness floor", cfg.freshness.floor, "Lowest freshness score (0–100) for very old details.", { min: 0, max: 100, step: "any" }],
  ];

  return (
    <div className="space-y-8">
      <PageHeader title="Listing ranking" sub={<>Organic ranking for search, destination and category pages. Every factor scores 0–100 and is combined with the weights below; filters run first and paid placements stay separate and labelled Sponsored. Changes need a reason and are audit-logged.</>}>
        <Act action={reset} fields={{}} ask="Reason to reset ranking to defaults" tone="danger">Reset to recommended defaults</Act>
      </PageHeader>
      {sp.msg && <p role="status" className="notice">{sp.msg}</p>}

      <form action={save} data-ranking className="space-y-8">
        <Section title="Factor weights" sub={<>Each factor is scored 0–100. Weights must add up to 100. Recommended defaults: {FACTORS.map((k) => `${LABELS[k]} ${DEFAULT_CONFIG.weights[k]}`).join(", ")}.</>}>
          <div className="py-4"><WeightTotal names={FACTORS.map((k) => `w_${k}`)} /></div>
          <div className="grid gap-x-6 gap-y-4 py-4 md:grid-cols-2">
            {FACTORS.map((k) => (
              <label key={k} className="grid gap-1">
                <span className="font-semibold text-gray-900">{LABELS[k]} weight</span>
                <input name={`w_${k}`} type="number" min={0} max={100} step="any" defaultValue={cfg.weights[k]} required className="input h-10 font-mono" />
                <span className="hint">{HINTS[k]} Default {DEFAULT_CONFIG.weights[k]}.</span>
              </label>
            ))}
          </div>
        </Section>

        <Section title="Other parameters" sub="Bayesian review prior, engagement window, new-listing exposure and freshness.">
          <div className="grid gap-x-6 gap-y-4 py-4 md:grid-cols-2">
            {rows.map(([name, label, value, hint, input]) => (
              <label key={name} className="grid gap-1">
                <span className="font-semibold text-gray-900">{label}</span>
                <input name={name} type="number" {...input} defaultValue={value} required className="input h-10 font-mono" />
                <span className="hint">{hint}</span>
              </label>
            ))}
          </div>
        </Section>

        <div className="flex flex-wrap items-end gap-3 border-t-2 border-pine-900 pt-4">
          <label className="label min-w-[16rem] flex-1">Reason for the change<input name="reason" required maxLength={300} className="input" /></label>
          <button className="btn-primary h-11">Save ranking settings</button>
        </div>
      </form>

      <Section title="Preview" sub="Uses the saved configuration. Pick a destination, category or query to see the top 10 organic listings with their factor scores; sponsored listings are excluded.">
        <form method="get" action="/admin/ranking" className="grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto]">
          <label className="label">Destination<select name="pdest" defaultValue={sp.pdest ?? ""} className="input h-10"><option value="">All</option>{dests.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}</select></label>
          <label className="label">Category<select name="pcat" defaultValue={sp.pcat ?? ""} className="input h-10"><option value="">All</option>{cats.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label>
          <label className="label">Query<input name="pq" defaultValue={sp.pq ?? ""} maxLength={100} placeholder="e.g. homestay chopta" className="input h-10" /></label>
          <button name="preview" value="1" className="btn-primary h-10 self-end">Preview</button>
        </form>
        {preview.length ? (
          <div className="overflow-x-auto py-4">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-gray-500">
                <tr>
                  <th className="py-2 pr-3 font-semibold">#</th><th className="py-2 pr-3 font-semibold">Listing</th>
                  <th className="py-2 pr-3 text-right font-semibold">Total</th><th className="py-2 pr-3 text-right font-semibold">Boost</th>
                  {FACTORS.map((k) => <th key={k} className="py-2 pr-3 text-right font-semibold">{LABELS[k]}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 font-mono tabular-nums">
                {preview.map((r, i) => (
                  <tr key={r.slug}>
                    <td className="py-2 pr-3">{i + 1}</td>
                    <td className="py-2 pr-3 font-sans"><span className="font-semibold text-pine-900">{r.name}</span><span className="block text-xs text-gray-500">{r.destination}</span></td>
                    <td className="py-2 pr-3 text-right font-semibold">{fmt(r.score.total)}</td>
                    <td className="py-2 pr-3 text-right">{r.score.boost ? `+${fmt(r.score.boost)}` : "—"}</td>
                    {FACTORS.map((k) => <td key={k} className="py-2 pr-3 text-right">{fmt(r.score.factors[k])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="py-4 text-gray-500">Choose a destination, category or query and press Preview.</p>}
      </Section>
    </div>
  );
}
