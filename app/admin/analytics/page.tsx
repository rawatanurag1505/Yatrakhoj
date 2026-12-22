import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import Section from "@/components/Section";
import { requireAdmin } from "@/lib/admin";
import { PERIODS, range, type Period } from "@/lib/analytics";
import { closure } from "@/lib/closure";
import { db } from "@/lib/db";
import { isOpenNow, parseHours } from "@/lib/hours";
import { placedIds } from "@/lib/placements";
import { compareRecommended, engagementFor, newListingBoost, rankInclude, rankingConfig, scoreAll } from "@/lib/ranking";

export const dynamic = "force-dynamic";
export const metadata = { title: "Analytics" };

type SP = { period?: string; dest?: string; cat?: string };
type Props = Record<string, unknown>;
const parseProps = (s: string): Props => { try { const v = JSON.parse(s); return v && typeof v === "object" && !Array.isArray(v) ? (v as Props) : {}; } catch { return {}; } };
const span = (r: { from: string; to: string }) => ({ gte: new Date(`${r.from}T00:00:00+05:30`), lte: new Date(`${r.to}T23:59:59.999+05:30`) });
const top = (m: Map<string, number>, n = 8) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const fmt = (n: number) => n.toLocaleString("en-IN");
const num = "font-mono font-semibold tabular-nums tracking-tight";

type Row = { name: string; impressions: number; views: number; whatsapp: number; calls: number; enquiries: number };
const emptyRow = (name: string): Row => ({ name, impressions: 0, views: 0, whatsapp: 0, calls: 0, enquiries: 0 });
const addRow = (m: Map<number, Row>, id: number, name: string, r: Row) => {
  const row = m.get(id) ?? emptyRow(name);
  row.impressions += r.impressions; row.views += r.views; row.whatsapp += r.whatsapp; row.calls += r.calls; row.enquiries += r.enquiries;
  m.set(id, row);
};
const tableRows = (m: Map<number, Row>) => [...m.values()].filter((r) => r.impressions || r.views || r.whatsapp || r.calls || r.enquiries)
  .sort((a, b) => b.impressions + b.views + b.whatsapp + b.calls + b.enquiries - (a.impressions + a.views + a.whatsapp + a.calls + a.enquiries));

export default async function AdminAnalytics({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin("analytics");
  const sp = await searchParams;
  const period: Period = sp.period && sp.period in PERIODS ? (sp.period as Period) : "30d";
  const r = range(PERIODS[period]), now = new Date();

  const [dests, cats] = await Promise.all([
    db.destination.findMany({ where: { published: true }, orderBy: { name: "asc" }, select: { id: true, slug: true, name: true, lat: true, lng: true } }),
    db.category.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, slug: true, name: true } }),
  ]);
  const dest = dests.find((d) => d.slug === sp.dest), cat = cats.find((c) => c.slug === sp.cat);

  const link = (over: Partial<{ period: Period; dest: string; cat: string }>) => {
    const v = { period, dest: sp.dest ?? "", cat: sp.cat ?? "", ...over }, q = new URLSearchParams();
    if (v.period !== "30d") q.set("period", v.period);
    if (v.dest) q.set("dest", v.dest);
    if (v.cat) q.set("cat", v.cat);
    return `/admin/analytics${q.size ? `?${q}` : ""}`;
  };

  // Filter businesses by primary destination/category; performance tables use the same set.
  const allBiz = await db.business.findMany({
    where: { status: "approved" },
    select: { id: true, name: true, slug: true, destinationId: true, categoryId: true, hours: true, tempClosed: true, closedMonths: true, destination: { select: { id: true, name: true } }, category: { select: { id: true, name: true } } },
  });
  const biz = allBiz.filter((b) => (!dest || b.destinationId === dest.id) && (!cat || b.categoryId === cat.id));
  const bizIds = new Set(biz.map((b) => b.id));
  const bizById = new Map(allBiz.map((b) => [b.id, b]));

  // One scan of the period's events, aggregated in JS (same tradeoff as the dashboard; move to SQL past ~10k listings).
  const [events, enquiryRows, reviewRows, savedTotal, savedByBiz] = await Promise.all([
    db.event.findMany({ where: { day: { gte: r.from, lte: r.to } }, select: { type: true, businessId: true, props: true } }),
    db.enquiry.groupBy({ by: ["businessId"], where: { businessId: { in: [...bizIds] }, createdAt: span(r) }, _count: { _all: true } }),
    db.review.groupBy({ by: ["status"], where: { businessId: { in: [...bizIds] }, createdAt: span(r) }, _count: { _all: true } }),
    db.tripItem.count({ where: { kind: "business", refId: { in: [...bizIds] } } }),
    db.tripItem.groupBy({
      by: ["refId"], where: { kind: "business", refId: { in: [...bizIds] } },
      _count: { refId: true }, orderBy: { _count: { refId: "desc" } }, take: 8,
    }),
  ]);

  const [consentRows, consentStart] = await Promise.all([
    db.consentCount.groupBy({ by: ["choice"], where: { day: { gte: r.from, lte: r.to } }, _sum: { count: true } }),
    db.consentCount.findFirst({ orderBy: { day: "asc" }, select: { day: true } }),
  ]);
  const consent = (c: string) => consentRows.find((x) => x.choice === c)?._sum.count ?? 0;
  const accepted = consent("accepted"), declined = consent("declined");

  const enquiriesByBiz = new Map<number, number>();
  for (const row of enquiryRows) enquiriesByBiz.set(row.businessId, row._count._all);
  const totalEnquiries = enquiryRows.reduce((s, row) => s + row._count._all, 0);
  const reviewByStatus = new Map(reviewRows.map((row) => [row.status, row._count._all]));
  const reviewsSubmitted = reviewRows.reduce((s, row) => s + row._count._all, 0), reviewsPublished = reviewByStatus.get("published") ?? 0;
  const reviewsPending = reviewByStatus.get("pending") ?? 0, reviewsRejected = reviewByStatus.get("rejected") ?? 0;
  const availability = { open: 0, closed: 0, unknown: 0, temp: 0, seasonal: 0 };
  for (const b of biz) {
    if (b.tempClosed) availability.temp++;
    else if (closure({ closedMonths: b.closedMonths ?? "", tempClosed: false }, now)) availability.seasonal++;
    else {
      const open = isOpenNow(parseHours(b.hours ?? ""), now);
      if (open === true) availability.open++;
      else if (open === false) availability.closed++;
      else availability.unknown++;
    }
  }

  const qCounts = new Map<string, number>(), zeroCounts = new Map<string, number>(), filterCounts = new Map<string, number>();
  const positions = new Map<number, number>(), per = new Map<number, Row>();
  let searches = 0, searchesWithFilters = 0, impressions = 0, profileViews = 0, whatsapp = 0, calls = 0, directions = 0, website = 0;
  let savesInPeriod = 0, unsavesInPeriod = 0, placementImpressions = 0, placementClicks = 0;

  const getPer = (id: number) => {
    let row = per.get(id);
    if (!row) { row = emptyRow(bizById.get(id)?.name ?? "Unknown"); per.set(id, row); }
    return row;
  };
  for (const e of events) {
    if (e.type === "search_performed") {
      searches++;
      const p = parseProps(e.props), q = typeof p.q === "string" ? p.q.trim() : "";
      if (q) qCounts.set(q, (qCounts.get(q) ?? 0) + 1);
      if (q && Number(p.results) === 0) zeroCounts.set(q, (zeroCounts.get(q) ?? 0) + 1);
      if (Number(p.filterCount) > 0) {
        searchesWithFilters++;
        const filters = typeof p.filters === "string" ? p.filters : "";
        for (const f of filters.split(", ").map((x) => x.trim()).filter(Boolean)) filterCounts.set(f, (filterCounts.get(f) ?? 0) + 1);
      }
      continue;
    }
    if (e.businessId == null || !bizIds.has(e.businessId)) continue;
    const row = getPer(e.businessId);
    if (e.type === "search_impression") {
      impressions++; row.impressions++;
      const pos = Number(parseProps(e.props).position);
      if (Number.isFinite(pos) && pos > 0) positions.set(pos, (positions.get(pos) ?? 0) + 1);
    } else if (e.type === "profile_view") { profileViews++; row.views++; }
    else if (e.type === "whatsapp_click") { whatsapp++; row.whatsapp++; }
    else if (e.type === "call_click") { calls++; row.calls++; }
    else if (e.type === "directions_click") { directions++; }
    else if (e.type === "website_click") { website++; }
    else if (e.type === "save") { savesInPeriod++; }
    else if (e.type === "unsave") { unsavesInPeriod++; }
    else if (e.type === "placement_impression") { placementImpressions++; }
    else if (e.type === "placement_click") { placementClicks++; }
  }
  for (const [businessId, n] of enquiriesByBiz) getPer(businessId).enquiries += n;

  // Category and destination performance, using each listing's primary destination and category.
  const byDest = new Map<number, Row>(), byCat = new Map<number, Row>();
  for (const b of biz) {
    const row = per.get(b.id) ?? emptyRow(b.name);
    addRow(byDest, b.destination.id, b.destination.name, row);
    addRow(byCat, b.category.id, b.category.name, row);
  }
  const destRows = tableRows(byDest), catRows = tableRows(byCat);
  const savedNames = new Map(allBiz.map((b) => [b.id, b]));

  // Ranking health under the saved configuration for the filtered listings. Sponsored placements for the selected
  // destination/category are excluded from the organic score distribution.
  const [cfg, allRankedBiz] = await Promise.all([
    rankingConfig(),
    db.business.findMany({ where: { id: { in: [...bizIds] } }, include: rankInclude }),
  ]);
  const excluded = new Set<number>();
  if (dest) for (const id of await placedIds("destination", { destinationId: dest.id })) excluded.add(id);
  if (dest && cat) for (const id of await placedIds("category", { destinationId: dest.id, categoryId: cat.id })) excluded.add(id);
  const rankedBiz = allRankedBiz.filter((b) => !excluded.has(b.id));
  const engagement = await engagementFor(rankedBiz.map((b) => b.id), cfg, now);
  const ctx = dest ? { destination: { id: dest.id, slug: dest.slug, lat: dest.lat, lng: dest.lng } } : {};
  const ranked = scoreAll(rankedBiz, ctx, { cfg, now, engagement, applyNewListingBoost: true }).sort(compareRecommended);
  const buckets = [0, 20, 40, 60, 80].map((lo) => ({ label: `${lo}–${lo + 20}`, n: ranked.filter((x) => x.score.total >= lo && (lo === 80 ? x.score.total <= 100 : x.score.total < lo + 20)).length }));
  const newCutoff = ranked.filter((x) => newListingBoost(x.item, cfg, now) > 0);
  const newInTop10 = ranked.slice(0, 10).filter((x) => newListingBoost(x.item, cfg, now) > 0).length;
  const top10 = ranked.slice(0, 10);

  const posRows = [...positions].sort((a, b) => a[0] - b[0]).slice(0, 12);
  const maxPos = Math.max(1, ...posRows.map(([, n]) => n));
  const maxQuery = Math.max(1, ...top(qCounts).map(([, n]) => n));

  const cards: [string, string][] = [
    ["Searches", fmt(searches)], ["Zero-result searches", fmt([...zeroCounts.values()].reduce((s, n) => s + n, 0))],
    ["Search impressions", fmt(impressions)], ["Profile views", fmt(profileViews)],
    ["WhatsApp clicks", fmt(whatsapp)], ["Phone clicks", fmt(calls)],
    ["Enquiries", fmt(totalEnquiries)], ["Save events", fmt(savesInPeriod)],
  ];
  const card = "rounded-[1.25rem] border border-gray-200/80 bg-white p-4";

  return (
    <div className="space-y-8">
      <PageHeader title="Analytics" sub="Consolidated traveller activity and listing performance. Bots, admins and each business's own team are excluded from events. Ranking health uses the saved configuration and the selected filters.">
        <nav aria-label="Period" className="flex rounded-xl bg-gray-100 p-1 text-sm">
          {(Object.keys(PERIODS) as Period[]).map((k) => (
            <Link key={k} href={link({ period: k })} aria-current={k === period ? "page" : undefined}
              className={`rounded-lg px-3 py-1.5 font-medium ${k === period ? "bg-white font-semibold text-pine-900 shadow-[0_1px_3px_rgba(18,59,93,0.14)]" : "text-gray-600 hover:text-pine-900"}`}>{k === "today" ? "Today" : `${PERIODS[k]} days`}</Link>
          ))}
        </nav>
      </PageHeader>

      <form method="get" action="/admin/analytics" className="flex flex-wrap items-end gap-3 border-t-2 border-pine-900 pt-4">
        {period !== "30d" && <input type="hidden" name="period" value={period} />}
        <label className="label">Destination<select name="dest" defaultValue={dest?.slug ?? ""} className="input h-10"><option value="">All destinations</option>{dests.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}</select></label>
        <label className="label">Category<select name="cat" defaultValue={cat?.slug ?? ""} className="input h-10"><option value="">All categories</option>{cats.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label>
        <button className="btn-primary h-10">Apply filters</button>
        {(dest || cat) && <Link href={link({ dest: "", cat: "" })} className="text-sm font-semibold text-pine-800 hover:underline">Clear filters</Link>}
        <span className="ml-auto text-sm text-gray-500">{r.from} to {r.to} · {fmt(biz.length)} approved listings</span>
      </form>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map(([label, value]) => <div key={label} className={card}><dt className="text-xs text-gray-500">{label}</dt><dd className={`${num} mt-1 text-2xl text-pine-900`}>{value}</dd></div>)}
      </dl>

      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
        <Section title="Searches" sub="Top queries, zero-result queries and filter usage. Site-wide: not narrowed by the destination or category filter.">
          <div className="space-y-5 py-4">
            <div>
              <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Top queries</p>
              {top(qCounts).length ? <ul className="mt-2 space-y-2 text-sm">{top(qCounts).map(([q, n]) => (
                <li key={q}><div className="flex justify-between gap-3"><span className="truncate">{q}</span><span className={`${num} text-pine-900`}>{n}</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-gray-100"><div className="h-full rounded-full bg-pine-600" style={{ width: `${(n / maxQuery) * 100}%` }} /></div></li>
              ))}</ul> : <p className="mt-1 text-sm text-gray-500">No searches recorded in this period.</p>}
            </div>
            <div>
              <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Zero-result queries</p>
              {top(zeroCounts).length ? <ul className="mt-2 space-y-1 text-sm">{top(zeroCounts).map(([q, n]) => <li key={q} className="flex justify-between gap-3"><span className="truncate">{q}</span><span className={`${num} text-red-700`}>{n}</span></li>)}</ul> : <p className="mt-1 text-sm text-gray-500">No zero-result searches in this period.</p>}
            </div>
            <div>
              <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Filter usage</p>
              <p className="mt-1 text-sm text-gray-700">{fmt(searchesWithFilters)} of {fmt(searches)} searches used a filter ({pct(searchesWithFilters, searches)}).</p>
              {top(filterCounts, 6).length > 0 && <ul className="mt-2 flex flex-wrap gap-2">{top(filterCounts, 6).map(([f, n]) => <li key={f} className="chip gap-1.5">{f}<span className="font-mono text-xs text-gray-500">{n}</span></li>)}</ul>}
            </div>
          </div>
        </Section>

        <Section title="Listing views" sub="Search impressions, profile views and clicks.">
          <div className="space-y-5 py-4">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {([["Impressions", impressions], ["Profile views", profileViews], ["Impression → view", pct(profileViews, impressions)], ["View → contact", pct(whatsapp + calls, profileViews)]] as const).map(([label, value]) => (
                <div key={label}><dt className="text-xs text-gray-500">{label}</dt><dd className={`${num} mt-0.5 text-lg text-pine-900`}>{typeof value === "number" ? fmt(value) : value}</dd></div>
              ))}
            </dl>
            <div>
              <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Impressions by position</p>
              {posRows.length ? <ul className="mt-2 space-y-1.5 text-sm">{posRows.map(([pos, n]) => (
                <li key={pos} className="grid grid-cols-[4.5rem_minmax(0,1fr)_3.5rem] items-center gap-2"><span className="text-gray-500">#{pos}</span>
                  <div className="h-2 rounded-full bg-gray-100"><div className="h-full rounded-full bg-pine-600" style={{ width: `${(n / maxPos) * 100}%` }} /></div>
                  <span className={`${num} text-right text-pine-900`}>{fmt(n)}</span></li>
              ))}</ul> : <p className="mt-1 text-sm text-gray-500">No search impressions in this period.</p>}
              <p className="mt-2 text-xs text-gray-500">Profile views carry no position, so the view rate is overall.</p>
            </div>
            <p className="text-sm text-gray-600">Directions clicks {fmt(directions)} · Website clicks {fmt(website)} · Sponsored impressions {fmt(placementImpressions)} · Sponsored clicks {fmt(placementClicks)}</p>
          </div>
        </Section>

        <Section title="Saved listings" sub="Saves in trip collections now (all time) and save/unsave events in this period.">
          <div className="space-y-4 py-4">
            <dl className="grid grid-cols-3 gap-3">
              <div><dt className="text-xs text-gray-500">Current saves (all time)</dt><dd className={`${num} text-xl text-pine-900`}>{fmt(savedTotal)}</dd></div>
              <div><dt className="text-xs text-gray-500">Save events in period</dt><dd className={`${num} text-xl text-pine-900`}>{fmt(savesInPeriod)}</dd></div>
              <div><dt className="text-xs text-gray-500">Unsave events in period</dt><dd className={`${num} text-xl text-pine-900`}>{fmt(unsavesInPeriod)}</dd></div>
            </dl>
            <div>
              <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Most saved listings (all time)</p>
              {savedByBiz.length ? <ol className="mt-2 space-y-1.5 text-sm">{savedByBiz.map((row, i) => {
                const b = savedNames.get(row.refId);
                return <li key={row.refId} className="flex items-baseline justify-between gap-3"><span className="min-w-0 truncate"><span className="mr-2 font-mono text-xs text-gray-400">{i + 1}</span>{b ? <Link href={`/business/${b.slug}`} className="font-semibold text-pine-800 hover:underline">{b.name}</Link> : <span className="text-gray-500">Listing #{row.refId}</span>}</span><span className={`${num} text-pine-900`}>{row._count.refId}</span></li>;
              })}</ol> : <p className="mt-1 text-sm text-gray-500">No saved listings yet.</p>}
              <p className="mt-2 text-xs text-gray-500">Current saves count listings kept in trip collections across trips; save events come from consenting visitors and are deduped per visitor per day.</p>
            </div>
          </div>
        </Section>

        <Section title="Enquiries and contact clicks" sub="WhatsApp, phone and enquiries for the filtered listings.">
          <div className="py-4">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
              {([["WhatsApp clicks", whatsapp], ["Phone clicks", calls], ["Enquiries", totalEnquiries], ["Enquiries per profile view", pct(totalEnquiries, profileViews)], ["Contacts per profile view", pct(whatsapp + calls, profileViews)], ["Enquiries per contact", pct(totalEnquiries, whatsapp + calls)]] as const).map(([label, value]) => (
                <div key={label}><dt className="text-gray-500">{label}</dt><dd className={`${num} mt-0.5 text-lg text-pine-900`}>{typeof value === "number" ? fmt(value) : value}</dd></div>
              ))}
            </dl>
          </div>
        </Section>
      </div>

      <Section title="Cookie consent" sub="Banner choices in this period, site-wide: the destination and category filters don't apply.">
        <div className="py-4">
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {([["Accepted", fmt(accepted)], ["Declined", fmt(declined)], ["Accept rate", pct(accepted, accepted + declined)], ["Withdrawn", fmt(consent("withdrawn"))]] as const).map(([label, value]) => (
              <div key={label}><dt className="text-gray-500">{label}</dt><dd className={`${num} mt-0.5 text-lg text-pine-900`}>{value}</dd></div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-gray-500">
            These count choices, not people: someone who resets and chooses again is counted again, your team included. Visitors who ignore the banner aren&apos;t counted.
            Withdrawn means an accepted choice was later reset from the footer. {consentStart ? `Counting began on ${consentStart.day}.` : "Nothing has been counted yet."}
          </p>
        </div>
      </Section>

      <Section title="Reviews and availability" sub="Review activity in the selected period and current owner-reported availability for the filtered listings.">
        <div className="grid gap-6 py-4 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Review activity</p>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {([["Submitted", reviewsSubmitted], ["Published", reviewsPublished], ["Pending", reviewsPending], ["Rejected", reviewsRejected]] as const).map(([label, value]) => (
                <div key={label}><dt className="text-gray-500">{label}</dt><dd className={`${num} mt-0.5 text-lg text-pine-900`}>{fmt(value)}</dd></div>
              ))}
            </dl>
            <p className="mt-2 text-xs text-gray-500">From the review table for the filtered listings; published reviews feed the Bayesian review score.</p>
          </div>
          <div>
            <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Reported availability now</p>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
              {([["Open now", availability.open], ["Closed now", availability.closed], ["Hours not set", availability.unknown], ["Temporarily closed", availability.temp], ["Seasonal closure", availability.seasonal]] as const).map(([label, value]) => (
                <div key={label}><dt className="text-gray-500">{label}</dt><dd className={`${num} mt-0.5 text-lg text-pine-900`}>{fmt(value)}</dd></div>
              ))}
            </dl>
            <p className="mt-2 text-xs text-gray-500">From each listing&apos;s opening hours, temporary closure and seasonal closed months.</p>
          </div>
        </div>
      </Section>

      <Section title="Category performance" sub="Impressions, profile views, contact clicks and enquiries by category.">
        {catRows.length ? (
          <div className="overflow-x-auto py-4">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-gray-500"><tr>
                <th className="py-2 pr-3 font-semibold">Category</th><th className="py-2 pr-3 text-right font-semibold">Impressions</th><th className="py-2 pr-3 text-right font-semibold">Profile views</th>
                <th className="py-2 pr-3 text-right font-semibold">WhatsApp</th><th className="py-2 pr-3 text-right font-semibold">Calls</th><th className="py-2 pr-3 text-right font-semibold">Enquiries</th><th className="py-2 text-right font-semibold">Enquiry / view</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-200 font-mono tabular-nums">
                {catRows.map((row) => <tr key={row.name}>
                  <td className="py-2 pr-3 font-sans font-semibold text-pine-900">{row.name}</td><td className="py-2 pr-3 text-right">{fmt(row.impressions)}</td><td className="py-2 pr-3 text-right">{fmt(row.views)}</td>
                  <td className="py-2 pr-3 text-right">{fmt(row.whatsapp)}</td><td className="py-2 pr-3 text-right">{fmt(row.calls)}</td><td className="py-2 pr-3 text-right">{fmt(row.enquiries)}</td><td className="py-2 text-right">{pct(row.enquiries, row.views)}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        ) : <p className="py-6 text-sm text-gray-500">No category activity for these filters in this period.</p>}
      </Section>

      <Section title="Destination performance" sub="Same metrics by each listing's primary destination.">
        {destRows.length ? (
          <div className="overflow-x-auto py-4">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-gray-500"><tr>
                <th className="py-2 pr-3 font-semibold">Destination</th><th className="py-2 pr-3 text-right font-semibold">Impressions</th><th className="py-2 pr-3 text-right font-semibold">Profile views</th>
                <th className="py-2 pr-3 text-right font-semibold">WhatsApp</th><th className="py-2 pr-3 text-right font-semibold">Calls</th><th className="py-2 pr-3 text-right font-semibold">Enquiries</th><th className="py-2 text-right font-semibold">Enquiry / view</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-200 font-mono tabular-nums">
                {destRows.map((row) => <tr key={row.name}>
                  <td className="py-2 pr-3 font-sans font-semibold text-pine-900">{row.name}</td><td className="py-2 pr-3 text-right">{fmt(row.impressions)}</td><td className="py-2 pr-3 text-right">{fmt(row.views)}</td>
                  <td className="py-2 pr-3 text-right">{fmt(row.whatsapp)}</td><td className="py-2 pr-3 text-right">{fmt(row.calls)}</td><td className="py-2 pr-3 text-right">{fmt(row.enquiries)}</td><td className="py-2 text-right">{pct(row.enquiries, row.views)}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        ) : <p className="py-6 text-sm text-gray-500">No destination activity for these filters in this period.</p>}
      </Section>

      <Section title="Ranking health" sub={`Organic score distribution and new-listing exposure under the saved configuration${dest ? ` for ${dest.name}` : ""}${cat ? ` · ${cat.name}` : ""}. Sponsored placements for the selected destination/category are excluded.`}>
        <div className="grid gap-6 py-4 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Score distribution (weighted total)</p>
            <ul className="mt-3 space-y-2 text-sm">{buckets.map((b) => (
              <li key={b.label} className="grid grid-cols-[4rem_minmax(0,1fr)_3.5rem] items-center gap-2"><span className="text-gray-500">{b.label}</span>
                <div className="h-2.5 rounded-full bg-gray-100"><div className="h-full rounded-full bg-pine-600" style={{ width: `${ranked.length ? (b.n / Math.max(...buckets.map((x) => x.n), 1)) * 100 : 0}%` }} /></div>
                <span className={`${num} text-right text-pine-900`}>{b.n}</span></li>
            ))}</ul>
            <p className="mt-2 text-xs text-gray-500">{ranked.length} approved listings scored; new-listing boost is shown separately from the weighted total.</p>
          </div>
          <div>
            <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">New listings</p>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-gray-500">In new-listing window</dt><dd className={`${num} text-xl text-pine-900`}>{newCutoff.length}</dd></div>
              <div><dt className="text-gray-500">In top 10 (Recommended)</dt><dd className={`${num} text-xl text-pine-900`}>{newInTop10}</dd></div>
            </dl>
            <p className="mt-2 text-xs text-gray-500">Window {cfg.newListing.days} days, max boost +{cfg.newListing.maxBoost} points, applied only to the Recommended order.</p>
            {top10.length > 0 && <ol className="mt-4 space-y-1 text-sm">{top10.map((x, i) => (
              <li key={x.item.id} className="flex items-baseline justify-between gap-3"><span className="min-w-0 truncate"><span className="mr-2 font-mono text-xs text-gray-400">{i + 1}</span><Link href={`/business/${x.item.slug}`} className="font-semibold text-pine-800 hover:underline">{x.item.name}</Link></span><span className="shrink-0 font-mono text-xs text-gray-600">{x.score.total.toFixed(1)}{x.score.boost > 0 ? ` +${x.score.boost.toFixed(1)}` : ""}</span></li>
            ))}</ol>}
          </div>
        </div>
      </Section>
    </div>
  );
}
