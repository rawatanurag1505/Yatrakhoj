import Link from "@/components/L";
import { alternates } from "@/lib/langurl";
import { ArrowRight, ArrowUpRight, ChatCircleText, CheckCircle, Storefront } from "@phosphor-icons/react/dist/ssr";
import BusinessCard, { cardInclude, NoListings } from "@/components/BusinessCard";
import DestinationMap, { coords } from "@/components/DestinationMap";
import Ridges from "@/components/Ridges";
import SearchBar from "@/components/SearchBar";
import Track from "@/components/Track";
import { db } from "@/lib/db";
import { score } from "@/lib/enquiry";
import { placed } from "@/lib/placements";
import { getLang } from "@/lib/lang";
import TravelAlerts from "@/components/TravelAlerts";
import { nm, tr } from "@/lib/i18n";
import Sponsored from "@/components/Sponsored";

export async function generateMetadata() {
  const lang = await getLang();
  return { alternates: alternates(lang, "/"), ...(lang === "hi" && { description: "हिमालय में भरोसेमंद स्थानीय होमस्टे, टैक्सी, ट्रेक और गाइड खोजें", openGraph: { locale: "hi_IN" } }) };
}
export const dynamic = "force-dynamic";

export default async function Home() {
  const lang = await getLang(), T = (s: string) => tr(lang, s);
  const [dests, cats, listed, sponsored] = await Promise.all([
    db.destination.findMany({ include: { _count: { select: { businesses: { where: { status: "approved" } } } } } }),
    db.category.findMany({ include: { _count: { select: { businesses: { where: { status: "approved" } } } } } }),
    db.business.findMany({ where: { status: "approved" }, include: cardInclude }),
    placed("home"),
  ]);
  const top = listed.filter((b) => !sponsored.some((s) => s.id === b.id)).sort((a, b) => score(b) - score(a)).slice(0, 6);
  const ranked = [...dests].sort((a, b) => b._count.businesses - a._count.businesses);

  return (
    <main>
      <TravelAlerts lang={lang} className="shell mt-6" />
      <Track events={[{ type: "search_impression", businessIds: top.map((b) => b.id), props: { page: "home" } }]} />
      {/* Hero: copy left, live map of real destinations right */}
      <section className="shell grid items-center gap-12 pt-10 pb-20 md:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <div className="space-y-8">
          <p className="eyebrow rise">Kedarnath · Tungnath · Madhmaheswar</p>
          <h1 className="rise text-4xl leading-[1.02] font-semibold tracking-tighter md:text-6xl" style={{ "--i": 1 } as React.CSSProperties}>
            {T("Your yatra, sorted with the people who live there.")}
          </h1>
          <p className="rise max-w-[52ch] text-base leading-relaxed text-gray-600 md:text-lg" style={{ "--i": 2 } as React.CSSProperties}>
            {T("Homestays, taxis, trek operators and guides across the Garhwal circuit. Compare them, read real reviews, then message the owner on WhatsApp directly.")}
          </p>
          <div className="rise space-y-4" style={{ "--i": 3 } as React.CSSProperties}>
            <SearchBar big lang={lang} />
            <div className="flex flex-wrap gap-2">
              {cats.filter((c) => c._count.businesses).map((c) => <Link key={c.id} href={`/search?q=${encodeURIComponent(c.name)}`} className="chip">{nm(lang, c)}</Link>)}
            </div>
          </div>
          <dl className="rise grid max-w-md grid-cols-3 gap-6 border-t border-gray-200 pt-6" style={{ "--i": 4 } as React.CSSProperties}>
            {[[listed.length, "listings"], [dests.length, "destinations"], [cats.length, "categories"]].map(([n, l]) => (
              <div key={l}><dt className="sr-only">{T(l as string)}</dt><dd className="font-mono text-2xl font-semibold tracking-tight">{n}</dd><p className="text-xs text-gray-500">{T(l as string)}</p></div>
            ))}
          </dl>
        </div>
        <div className="rise" style={{ "--i": 2 } as React.CSSProperties}>
          <DestinationMap dests={dests.map((d) => ({ ...d, count: d._count.businesses }))} />
        </div>
      </section>

      {/* Destinations: asymmetric bento, busiest first */}
      <section id="destinations" className="shell scroll-mt-24 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2"><p className="eyebrow">{T("Destinations")}</p><h2 className="text-3xl font-semibold tracking-tight md:text-4xl">{T("Where are you headed?")}</h2></div>
          <p className="max-w-sm text-sm text-gray-500">{T("Each guide lists what's open there, from the last motorable road to the temple.")}</p>
        </div>
        <div className="grid auto-rows-[220px] gap-4 md:grid-cols-4">
          {ranked.map((d, i) => (
            <Link key={d.id} href={`/${d.slug}`} style={{ "--i": i } as React.CSSProperties}
              className={`group rise lift relative overflow-hidden rounded-[1.75rem] border border-gray-200/80 ${i === 0 ? "md:col-span-2 md:row-span-2" : ""} ${i === ranked.length - 1 && ranked.length % 4 === 2 ? "md:col-span-2" : ""}`}>
              <Ridges seed={d.slug} className="absolute inset-0 size-full transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.05]" />
              <div className="absolute inset-0 bg-gradient-to-t from-pine-950/70 via-pine-950/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-6 text-white">
                <div>
                  <p className="font-mono text-[10px] tracking-widest text-white/70 uppercase">{coords(d.lat, d.lng)}</p>
                  <h3 className={`font-semibold tracking-tight ${i === 0 ? "text-3xl md:text-4xl" : "text-2xl"}`}>{nm(lang, d)}</h3>
                  <p className="text-sm text-white/75">{d._count.businesses ? (lang === "hi" ? `${d._count.businesses} स्थानीय लिस्टिंग` : `${d._count.businesses} local listing${d._count.businesses > 1 ? "s" : ""}`) : T("Listings coming soon")}</p>
                </div>
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] backdrop-blur transition-transform group-hover:rotate-45"><ArrowUpRight size={18} /></span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <Sponsored list={sponsored} slot="home" className="shell mt-24" />

      {/* Top rated */}
      <section className="shell mt-24 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2"><p className="eyebrow">{T("Well rated")}</p><h2 className="text-3xl font-semibold tracking-tight md:text-4xl">{T("Travellers keep coming back to these")}</h2></div>
          <Link href="/search" className="flex items-center gap-1.5 text-sm font-medium text-pine-800 hover:gap-2.5">{T("See every listing")} <ArrowRight size={16} /></Link>
        </div>
        {top.length
          ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{top.map((b, i) => <BusinessCard key={b.id} b={b} i={i} />)}</div>
          : <NoListings title={T("No listings yet")}>{T("The first approved businesses will show up here.")}</NoListings>}
      </section>

      {/* For owners: zig-zag split */}
      <section className="shell mt-24">
        <div className="grid overflow-hidden rounded-[2rem] bg-pine-900 text-white md:grid-cols-[1fr_1.1fr]">
          <div className="relative min-h-[260px]">
            <Ridges seed="owners-panel" animate className="absolute inset-0 size-full opacity-90" />
            <div className="absolute inset-0 bg-gradient-to-r from-transparent to-pine-900 max-md:bg-gradient-to-b" />
          </div>
          <div className="space-y-7 p-8 md:p-12">
            <p className="font-mono text-[11px] tracking-[0.18em] text-pine-200 uppercase">{T("For homestays, taxis and guides")}</p>
            <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">{T("Get enquiries straight to your WhatsApp.")}</h2>
            <ol className="space-y-4 text-pine-100">
              {[[Storefront, T("List your business free. Add photos, prices and what you offer.")], [CheckCircle, T("We check every listing before it goes live, so travellers trust it.")], [ChatCircleText, T("Travellers message you directly. No commission, no middleman.")]].map(([Icon, t], i) => {
                const I = Icon as typeof Storefront;
                return <li key={i} className="flex gap-3"><I size={22} className="mt-0.5 shrink-0 text-pine-300" /><span className="leading-relaxed">{t as string}</span></li>;
              })}
            </ol>
            <Link href="/register" className="btn h-12 bg-white px-6 text-pine-900 hover:bg-pine-50">{T("List your business")} <ArrowRight size={16} /></Link>
          </div>
        </div>
      </section>
    </main>
  );
}
