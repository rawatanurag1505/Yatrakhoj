import Link from "@/components/L";
import { List, SquaresFour, X } from "@phosphor-icons/react/dist/ssr";
import { cookies } from "next/headers";
import BusinessCard, { cardInclude, NoListings } from "@/components/BusinessCard";
import BusinessRow from "@/components/BusinessRow";
import SubmitSelect from "@/components/SubmitSelect";
import NearMe from "@/components/NearMe";
import ResultsMap from "@/components/ResultsMap";
import SearchBar from "@/components/SearchBar";
import Track from "@/components/Track";
import Sponsored from "@/components/Sponsored";
import { placed, placedIds } from "@/lib/placements";
import { facilityList } from "@/lib/attributes";
import { choices } from "@/lib/choices";
import { db } from "@/lib/db";
import { getLang } from "@/lib/lang";
import { localize } from "@/lib/langurl";
import { nm, tr } from "@/lib/i18n";
import { todayIst } from "@/lib/bookings";
import type { TripStatus } from "@/lib/closure";
import { didYouMean, kmFor, parseFilters, popularSearches, searchBusinesses, searchHref, SORTS, vocabulary } from "@/lib/search";
export const dynamic = "force-dynamic";
export const metadata = { title: "Search", robots: { index: false, follow: true } }; // SEO-08
type SP = { q?: string; sort?: string; cat?: string; dest?: string; rating?: string; max?: string; verified?: string; am?: string | string[]; open?: string; near?: string; radius?: string; bbox?: string; from?: string; to?: string };
// cards or list, remembered on this device; a cookie so the page arrives already in the chosen view
async function setView(view: "cards" | "list") {
  "use server";
  (await cookies()).set("yk_view", view === "list" ? "list" : "cards", { path: "/", maxAge: 31536000, sameSite: "lax" });
}

export default async function Search({ searchParams }: { searchParams: Promise<SP> }) {
  const facilities = facilityList(await choices()), f = parseFilters(await searchParams, facilities), q = f.q, lang = await getLang(), T = (s: string) => tr(lang, s);
  // only listings that match the query can take the search slot; active search-slot listings never enter organic scoring
  let matchedIds: number[] = [], trip = new Map<number, TripStatus>();
  const exclude = q ? await placedIds("search") : [];
  const [list, dests, cats] = await Promise.all([
    searchBusinesses(f, cardInclude, { exclude, onMatched: (ids) => { matchedIds = ids; }, onTrip: (t) => { trip = t; } }),
    db.destination.findMany({ where: { published: true }, orderBy: { name: "asc" } }),
    db.category.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  const sponsored = q ? await placed("search", { among: matchedIds }) : [], organic = list, total = organic.length + sponsored.length;
  const maybe = !total && q ? didYouMean(q, await vocabulary()) : null, popular = total ? [] : await popularSearches();
  const popularListings = total ? [] : await db.business.findMany({ where: { status: "approved", destination: { published: true } }, include: cardInclude, orderBy: [{ reviewCount: "desc" }, { rating: "desc" }], take: 3 });
  // each applied filter, as a chip that removes just that one (SRCH-10)
  const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  // [what the chip says, where it goes, what analytics calls it when the label itself is one-off]
  const chips: [string, string, string?][] = [
    ...(f.from ? [[f.to ? `${day(f.from)} – ${day(f.to)}` : day(f.from), searchHref(f, { from: "", to: "" }), "Travel dates"] as [string, string, string]] : []),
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
  const NONE = { cat: "", dest: "", rating: 0, max: 0, verified: false, am: [], open: false, near: "", radius: 0, bbox: "", from: "", to: "" }, CLEAR = searchHref({ ...f, ...NONE });
  const pins = organic.filter((b) => b.lat != null && b.lng != null).map((b) => ({ slug: b.slug, name: nm(lang, b), lat: b.lat!, lng: b.lng!, note: nm(lang, b.destination), kind: nm(lang, b.category) }));
  const centre = organic[0]?.destination ?? dests.find((d) => d.slug === f.dest) ?? dests[0];
  const view = (await cookies()).get("yk_view")?.value === "list" ? "list" : "cards";
  const away = (b: (typeof organic)[number]) => { const km = kmFor(b, f); return km == null ? undefined : `${km < 1 ? "under 1" : km.toFixed(1)} km ${f.near ? T("from you") : T("from the centre")}`; };
  // said only when the owner marked something: there are no bookings, so never "available"
  const shut = (b: { id: number }) => { const s = trip.get(b.id); return s === "closed" ? T("Closed on your dates") : s === "part" ? T("Closed for part of your dates") : undefined; };
  const note = (b: (typeof organic)[number]) => (away(b) || shut(b) ? <>{away(b)}{away(b) && shut(b) && " · "}{shut(b) && <b className="font-semibold text-red-700">{shut(b)}</b>}</> : undefined);
  const group = "space-y-2 border-t border-gray-200 pt-4", head = "text-sm font-bold text-pine-900";
  const pill = "flex h-9 cursor-pointer items-center justify-center rounded-lg text-sm text-gray-600 has-[:checked]:bg-white has-[:checked]:font-semibold has-[:checked]:text-pine-900 has-[:checked]:shadow-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-pine-400";
  const tab = (on: boolean) => `flex h-8 items-center gap-1.5 rounded-lg px-3 transition active:scale-[0.98] ${on ? "bg-white font-semibold text-pine-900 shadow-sm" : "text-gray-600 hover:text-pine-900"}`;
  return (
    <main data-workspace className="shell -mb-16 space-y-6 pt-8 md:pt-10">
      <Track events={[{ type: "search_performed", props: { q: q.slice(0, 100), results: total, filters: chips.map(([label, , name]) => name ?? label).join(", ").slice(0, 120), filterCount: chips.length } }, { type: "search_impression", businessIds: organic.map((b) => b.id), props: { page: "search" } }]} />
      <SearchBar q={q} lang={lang} />
      <div className="grid items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-10">
        <aside className="min-w-0 space-y-3">
          <input id="show-filters" type="checkbox" className="peer sr-only lg:hidden" />
          <label htmlFor="show-filters" className="btn-ghost h-11 w-fit cursor-pointer px-5 peer-focus-visible:ring-2 peer-focus-visible:ring-pine-400 lg:hidden">{T("Filters")}{chips.length ? ` (${chips.length})` : ""}</label>
          <form id="filters" key={searchHref(f)} action={localize(lang, "/search")} className="space-y-4 border-t-2 border-pine-900 pt-3 max-lg:hidden max-lg:peer-checked:block">
            <input type="hidden" name="q" value={q} /><input type="hidden" name="near" value={f.near} /><input type="hidden" name="bbox" value={f.bbox} />
            <h2 className="text-base font-bold text-pine-900">{T("Filters")}</h2>
            <fieldset className="space-y-2">
              <legend className={`${head} mb-2`}>{T("Travel dates")}</legend>
              <label className="label">{T("Arrive")}<input type="date" name="from" min={todayIst()} defaultValue={f.from} className="input h-10 w-full" /></label>
              <label className="label">{T("Leave")}<input type="date" name="to" min={todayIst()} defaultValue={f.to} className="input h-10 w-full" /></label>
              <p className="hint">{T("Shows which listings are closed on your dates.")}</p>
            </fieldset>
            <label className="label">{T("Destination")}<select name="dest" defaultValue={f.dest} className="input h-10"><option value="">{T("All")}</option>{dests.map((d) => <option key={d.id} value={d.slug}>{nm(lang, d)}</option>)}</select></label>
            <label className="label">{T("Category")}<select name="cat" defaultValue={f.cat} className="input h-10"><option value="">{T("All")}</option>{cats.map((c) => <option key={c.id} value={c.slug}>{nm(lang, c)}</option>)}</select></label>
            <label className="label">{T("Max price")} ₹<input name="max" type="number" min={1} defaultValue={f.max || ""} placeholder={T("Any")} className="input h-10 font-mono" /></label>
            <fieldset className={group}><legend className={`${head} float-left mb-2 w-full`}>{T("Rating")}</legend>
              <div className="clear-both grid grid-cols-3 rounded-xl bg-gray-100 p-1">{[["", T("Any")], ["3", "3+"], ["4", "4+"]].map(([v, label]) => <label key={v} className={pill}><input type="radio" name="rating" value={v} defaultChecked={String(f.rating || "") === v} className="sr-only" />{label}</label>)}</div></fieldset>
            <div className={group}>
              <label className="label">{T("Within")}<select name="radius" defaultValue={f.radius || ""} className="input h-10"><option value="">{T("Any")}</option>{[5, 10, 25, 50, 100].map((r) => <option key={r} value={r}>{r} km</option>)}</select></label>
              <NearMe label={T("Near me")} denied={T("Location not shared. Pick a destination to sort from its centre.")} />
            </div>
            <div className={`${group} text-sm`}>
              <label className="flex h-8 items-center gap-2.5"><input type="checkbox" name="open" value="1" defaultChecked={f.open} className="size-4" />{T("Open now")}</label>
              <label className="flex h-8 items-center gap-2.5"><input type="checkbox" name="verified" value="1" defaultChecked={f.verified} className="size-4" />{T("Verified only")}</label>
            </div>
            <details className="border-t border-gray-200 pt-4" open={f.am.length > 0}><summary className={`${head} cursor-pointer`}>{T("Facilities")}</summary>
              <div className="mt-3 flex flex-wrap gap-2">{facilities.map((a) => <label key={a} className="chip h-9 cursor-pointer gap-1.5 has-[:checked]:border-pine-700 has-[:checked]:bg-pine-50"><input type="checkbox" name="am" value={a} defaultChecked={f.am.includes(a)} />{a}</label>)}</div></details>
            <button className="btn-primary h-11 w-full">{T("Apply")}</button>
          </form>
        </aside>
        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-pine-900 pt-3">
            <p className="text-sm text-gray-600" aria-live="polite">
              {q ? <><span className="font-mono text-base font-semibold text-ink">{total}</span> result{total === 1 ? "" : "s"} for “{q}”</> : <>All <span className="font-mono text-base font-semibold text-ink">{total}</span> listing{total === 1 ? "" : "s"}</>}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <SubmitSelect form="filters" name="sort" defaultValue={f.sort} key={f.sort} aria-label={T("Sort by")} className="h-10 rounded-xl border border-gray-300 bg-white px-3">{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{T(v)}</option>)}</SubmitSelect>
              <form role="group" aria-label={T("View")} className="flex rounded-xl bg-gray-100 p-1">
                <button formAction={setView.bind(null, "cards")} aria-pressed={view === "cards"} className={tab(view === "cards")}><SquaresFour size={16} />{T("Cards")}</button>
                <button formAction={setView.bind(null, "list")} aria-pressed={view === "list"} className={tab(view === "list")}><List size={16} />{T("List")}</button>
              </form>
            </div>
          </div>
      {f.sort === "distance" && !f.near && !f.dest && <p className="text-sm text-gray-500">{T("Tap Near me, or pick a destination, to sort by distance.")}</p>}
      {!!chips.length && (
        <div className="flex flex-wrap items-center gap-2" aria-label={T("Applied filters")}>
          {chips.map(([label, href]) => <Link key={label} href={href} className="chip gap-1.5" aria-label={`${T("Remove")} ${label}`}>{label}<X size={12} /></Link>)}
          <Link href={CLEAR} className="text-sm font-semibold text-pine-800 hover:underline">{T("Clear all")}</Link>
        </div>
      )}
      <Sponsored list={sponsored} slot="search" view={view === "list" ? "rows" : "cards"} note={(b) => shut(b) && <b className="font-semibold text-red-700">{shut(b)}</b>} />
      {organic.length
        ? <div className="space-y-5">
            {centre && <ResultsMap pins={pins} bbox={f.bbox} centre={centre} labels={{ show: T("Show map"), hide: T("Hide map"), area: T("Search this area"), shown: `${pins.length} of ${organic.length} ${T("listings have a map pin.")}` }} />}
            {view === "list"
              ? <div className="divide-y divide-gray-200 border-y border-gray-200">{organic.map((b, i) => <BusinessRow key={b.id} b={b} i={i} note={note(b)} />)}</div>
              : <div className="grid gap-5 grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))]">{organic.map((b, i) => <div key={b.id}><BusinessCard b={b} i={i} />{note(b) && <p className="px-1 pt-1.5 text-xs text-gray-500">{note(b)}</p>}</div>)}</div>}
          </div>
        : total ? null : <NoListings title={q ? `Nothing matches “${q}”` : "Nothing matches these filters"}>
            {maybe && <p className="mb-2">{T("Did you mean")} <Link href={searchHref({ ...f, q: maybe })} className="font-bold text-pine-800 underline">{maybe}</Link>?</p>}
            {!!chips.length && <p className="mb-2"><Link href={CLEAR} className="font-bold text-pine-800 underline">{T("Remove the filters")}</Link></p>}
            <p>{T("Try fewer words, or browse a destination:")}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">{dests.map((d) => <Link key={d.id} href={`/${d.slug}`} className="chip">{nm(lang, d)}</Link>)}</div>
            {!!popular.length && <><p className="mt-5">{T("Popular searches")}</p><div className="mt-3 flex flex-wrap justify-center gap-2">{popular.map((s) => <Link key={s} href={searchHref({ ...f, q: s, ...NONE })} className="chip">{s}</Link>)}</div></>}
          </NoListings>}
      {/* SRCH-14: something to look at when nothing matches */}
      {!total && popularListings.length > 0 && <section className="mt-10 space-y-4"><h2 className="text-xl font-semibold tracking-tight">{T("Popular listings")}</h2>
        <div className="grid gap-5 grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))]">{popularListings.map((b, i) => <BusinessCard key={b.id} b={b} i={i} />)}</div></section>}
        </div>
      </div>
    </main>
  );
}
