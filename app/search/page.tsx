import Link from "@/components/L";
import { X } from "@phosphor-icons/react/dist/ssr";
import BusinessCard, { cardInclude, NoListings } from "@/components/BusinessCard";
import NearMe from "@/components/NearMe";
import ResultsMap from "@/components/ResultsMap";
import SearchBar from "@/components/SearchBar";
import Track from "@/components/Track";
import Sponsored from "@/components/Sponsored";
import { placed } from "@/lib/placements";
import { facilityList } from "@/lib/attributes";
import { choices } from "@/lib/choices";
import { db } from "@/lib/db";
import { getLang } from "@/lib/lang";
import { nm, tr } from "@/lib/i18n";
import { didYouMean, kmFor, parseFilters, popularSearches, searchBusinesses, searchHref, SORTS, vocabulary } from "@/lib/search";
export const dynamic = "force-dynamic";
export const metadata = { title: "Search", robots: { index: false, follow: true } }; // SEO-08
type SP = { q?: string; sort?: string; cat?: string; dest?: string; rating?: string; max?: string; verified?: string; am?: string | string[]; open?: string; near?: string; radius?: string; bbox?: string };
export default async function Search({ searchParams }: { searchParams: Promise<SP> }) {
  const facilities = facilityList(await choices()), f = parseFilters(await searchParams, facilities), q = f.q, lang = await getLang(), T = (s: string) => tr(lang, s);
  const [list, dests, cats] = await Promise.all([searchBusinesses(f, cardInclude), db.destination.findMany({ where: { published: true }, orderBy: { name: "asc" } }), db.category.findMany({ where: { active: true }, orderBy: { name: "asc" } })]);
  // only listings that match the query can take the search slot
  const sponsored = q ? await placed("search", { among: list.map((b) => b.id) }) : [], organic = list.filter((b) => !sponsored.some((s) => s.id === b.id));
  const maybe = !list.length && q ? didYouMean(q, await vocabulary()) : null, popular = list.length ? [] : await popularSearches();
  const popularListings = list.length ? [] : await db.business.findMany({ where: { status: "approved", destination: { published: true } }, include: cardInclude, orderBy: [{ reviewCount: "desc" }, { rating: "desc" }], take: 3 });
  // each applied filter, as a chip that removes just that one (SRCH-10)
  const chips: [string, string][] = [
    ...(f.cat ? [[cats.find((c) => c.slug === f.cat)?.name ?? f.cat, searchHref(f, { cat: "" })] as [string, string]] : []),
    ...(f.dest ? [[dests.find((d) => d.slug === f.dest)?.name ?? f.dest, searchHref(f, { dest: "" })] as [string, string]] : []),
    ...(f.rating ? [[`${f.rating}+ stars`, searchHref(f, { rating: "" })] as [string, string]] : []),
    ...(f.max ? [[`Up to ₹${f.max.toLocaleString("en-IN")}`, searchHref(f, { max: "" })] as [string, string]] : []),
    ...(f.verified ? [["Verified only", searchHref(f, { verified: "" })] as [string, string]] : []),
    ...(f.open ? [["Open now", searchHref(f, { open: "" })] as [string, string]] : []),
    ...(f.near ? [[f.radius ? `Within ${f.radius} km of you` : "Near you", searchHref(f, { near: "", radius: 0 })] as [string, string]] : f.radius ? [[`Within ${f.radius} km of ${dests.find((d) => d.slug === f.dest)?.name ?? "the centre"}`, searchHref(f, { radius: 0 })] as [string, string]] : []),
    ...(f.bbox ? [["Map area", searchHref(f, { bbox: "" })] as [string, string]] : []),
    ...f.am.map((a) => [a, searchHref(f, { am: f.am.filter((x) => x !== a) })] as [string, string]),
  ];
  const NONE = { cat: "", dest: "", rating: 0, max: 0, verified: false, am: [], open: false, near: "", radius: 0, bbox: "" }, CLEAR = searchHref({ ...f, ...NONE });
  const pins = organic.filter((b) => b.lat != null && b.lng != null).map((b) => ({ slug: b.slug, name: nm(lang, b), lat: b.lat!, lng: b.lng!, note: nm(lang, b.destination), kind: nm(lang, b.category) }));
  const centre = organic[0]?.destination ?? dests.find((d) => d.slug === f.dest) ?? dests[0];
  const sel = "h-10 rounded-xl border border-gray-300 bg-white px-3 text-sm";
  return (
    <main className="shell space-y-8 pt-8 md:pt-12">
      <Track events={[{ type: "search_performed", props: { q: q.slice(0, 100), results: list.length, filters: chips.map(([label]) => label).join(", ").slice(0, 120), filterCount: chips.length } }, { type: "search_impression", businessIds: organic.map((b) => b.id), props: { page: "search" } }]} />
      <div className="max-w-2xl space-y-4">
        <SearchBar q={q} lang={lang} />
        <p className="text-sm text-gray-500" aria-live="polite">
          {q ? <><span className="font-mono text-ink">{list.length}</span> result{list.length === 1 ? "" : "s"} for “{q}”</> : <>All <span className="font-mono text-ink">{list.length}</span> listing{list.length === 1 ? "" : "s"}</>}
        </p>
      </div>
      <div className="space-y-3">
        <input id="show-filters" type="checkbox" className="peer sr-only md:hidden" />
        <label htmlFor="show-filters" className="btn-ghost h-11 w-fit cursor-pointer px-5 peer-focus-visible:ring-2 peer-focus-visible:ring-pine-400 md:hidden">{T("Filters")}{chips.length ? ` (${chips.length})` : ""}</label>
      <form action="/search" className="panel space-y-4 p-4 max-md:hidden max-md:peer-checked:block">
        <input type="hidden" name="q" value={q} /><input type="hidden" name="near" value={f.near} /><input type="hidden" name="bbox" value={f.bbox} />
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="space-y-1"><span className="label">{T("Sort by")}</span><select name="sort" defaultValue={f.sort} className={sel}>{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{T(v)}</option>)}</select></label>
          <label className="space-y-1"><span className="label">{T("Category")}</span><select name="cat" defaultValue={f.cat} className={sel}><option value="">{T("All")}</option>{cats.map((c) => <option key={c.id} value={c.slug}>{nm(lang, c)}</option>)}</select></label>
          <label className="space-y-1"><span className="label">{T("Destination")}</span><select name="dest" defaultValue={f.dest} className={sel}><option value="">{T("All")}</option>{dests.map((d) => <option key={d.id} value={d.slug}>{nm(lang, d)}</option>)}</select></label>
          <label className="space-y-1"><span className="label">{T("Rating")}</span><select name="rating" defaultValue={f.rating || ""} className={sel}><option value="">{T("Any")}</option><option value="3">3+</option><option value="4">4+</option></select></label>
          <label className="space-y-1"><span className="label">{T("Max price")} ₹</span><input name="max" type="number" min={1} defaultValue={f.max || ""} className={`${sel} w-28`} /></label>
          <label className="space-y-1"><span className="label">{T("Within")}</span><select name="radius" defaultValue={f.radius || ""} className={sel}><option value="">{T("Any")}</option>{[5, 10, 25, 50, 100].map((r) => <option key={r} value={r}>{r} km</option>)}</select></label>
          <NearMe label={T("Near me")} denied={T("Location not shared. Pick a destination to sort from its centre.")} />
          <label className="flex h-10 items-center gap-2"><input type="checkbox" name="open" value="1" defaultChecked={f.open} className="size-4" />{T("Open now")}</label>
          <label className="flex h-10 items-center gap-2"><input type="checkbox" name="verified" value="1" defaultChecked={f.verified} className="size-4" />{T("Verified only")}</label>
        </div>
        <details open={f.am.length > 0}><summary className="cursor-pointer text-sm font-semibold text-pine-800">{T("Facilities")}</summary>
          <div className="mt-3 flex flex-wrap gap-2">{facilities.map((a) => <label key={a} className="chip h-9 cursor-pointer gap-1.5 has-[:checked]:border-pine-700 has-[:checked]:bg-pine-50"><input type="checkbox" name="am" value={a} defaultChecked={f.am.includes(a)} />{a}</label>)}</div></details>
        <button className="btn-primary h-10 px-5">{T("Apply")}</button>
      </form>
      </div>
      {f.sort === "distance" && !f.near && !f.dest && <p className="text-sm text-gray-500">{T("Tap Near me, or pick a destination, to sort by distance.")}</p>}
      {!!chips.length && (
        <div className="flex flex-wrap items-center gap-2" aria-label={T("Applied filters")}>
          {chips.map(([label, href]) => <Link key={label} href={href} className="chip gap-1.5" aria-label={`${T("Remove")} ${label}`}>{label}<X size={12} /></Link>)}
          <Link href={CLEAR} className="text-sm font-semibold text-pine-800 hover:underline">{T("Clear all")}</Link>
        </div>
      )}
      <Sponsored list={sponsored} slot="search" />
      {list.length
        ? <div className="space-y-5">
            {centre && <ResultsMap pins={pins} bbox={f.bbox} centre={centre} labels={{ show: T("Show map"), hide: T("Hide map"), area: T("Search this area"), shown: `${pins.length} of ${organic.length} ${T("listings have a map pin.")}` }} />}
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{organic.map((b, i) => { const km = kmFor(b, f); return <div key={b.id}><BusinessCard b={b} i={i} />{km != null && <p className="px-1 pt-1.5 text-xs text-gray-500">{km < 1 ? "under 1" : km.toFixed(1)} km {f.near ? T("from you") : T("from the centre")}</p>}</div>; })}</div>
          </div>
        : <NoListings title={`Nothing matches “${q}”`}>
            {maybe && <p className="mb-2">{T("Did you mean")} <Link href={searchHref({ ...f, q: maybe })} className="font-bold text-pine-800 underline">{maybe}</Link>?</p>}
            {!!chips.length && <p className="mb-2"><Link href={CLEAR} className="font-bold text-pine-800 underline">{T("Remove the filters")}</Link></p>}
            <p>{T("Try fewer words, or browse a destination:")}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">{dests.map((d) => <Link key={d.id} href={`/${d.slug}`} className="chip">{nm(lang, d)}</Link>)}</div>
            {!!popular.length && <><p className="mt-5">{T("Popular searches")}</p><div className="mt-3 flex flex-wrap justify-center gap-2">{popular.map((s) => <Link key={s} href={searchHref({ ...f, q: s, ...NONE })} className="chip">{s}</Link>)}</div></>}
          </NoListings>}
      {/* SRCH-14: something to look at when nothing matches */}
      {!list.length && popularListings.length > 0 && <section className="mt-10 space-y-4"><h2 className="text-xl font-semibold tracking-tight">{T("Popular listings")}</h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{popularListings.map((b, i) => <BusinessCard key={b.id} b={b} i={i} />)}</div></section>}
    </main>
  );
}
