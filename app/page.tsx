import Link from "@/components/L";
import { alternates } from "@/lib/langurl";
import { ArrowRight, ArrowUpRight, ChatCircleText, CheckCircle, MapPin, Mountains, Star, Storefront } from "@phosphor-icons/react/dist/ssr";
import BusinessCard, { NoListings } from "@/components/BusinessCard";
import { coords } from "@/lib/places";
import { iconFor } from "@/components/categoryIcon";
import Ridges from "@/components/Ridges";
import { photoUrl } from "@/lib/photos";
import SearchBar from "@/components/SearchBar";
import Track from "@/components/Track";
import { db } from "@/lib/db";
import { organicOnly, rankInclude, rankList, rankingConfig } from "@/lib/ranking";
import { placed, placedIds } from "@/lib/placements";
import { getLang } from "@/lib/lang";
import TravelAlerts from "@/components/TravelAlerts";
import { nm, tr } from "@/lib/i18n";
import { indexFor } from "@/lib/blog";
import Sponsored from "@/components/Sponsored";
import { lineList, pairList, publicPage, txt } from "@/lib/pages";

export async function generateMetadata() {
  const lang = await getLang(), page = await publicPage("home", lang);
  return {
    ...(page.seoTitle && { title: page.seoTitle }), description: page.metaDescription, alternates: alternates(lang, "/"),
    ...(lang === "hi" && { openGraph: { locale: "hi_IN" } }),
  };
}
export const dynamic = "force-dynamic";

const TRUST_ICONS = [CheckCircle, ChatCircleText, Star, Mountains] as const;
const PROMISE_ICONS = [Storefront, CheckCircle, ChatCircleText] as const;

export default async function Home() {
  const lang = await getLang(), T = (s: string) => tr(lang, s);
  const [page, dests, cats, listed, sponsored, paidIds, guides, cfg] = await Promise.all([
    publicPage("home", lang),
    db.destination.findMany({ where: { published: true }, include: { _count: { select: { businesses: { where: { status: "approved" } } } } } }),
    db.category.findMany({ where: { active: true }, include: { _count: { select: { businesses: { where: { status: "approved" } } } } } }),
    db.business.findMany({ where: { status: "approved" }, include: rankInclude }),
    placed("home"),
    placedIds("home"),
    indexFor(lang).then((p) => p.slice(0, 3)),
    rankingConfig(),
  ]);
  const c = page.content, trust = pairList(c, "trustItems"), promises = lineList(c, "ownerPromises");
  const top = (await rankList(organicOnly(listed, paidIds.map((id) => ({ id }))), {}, { cfg, applyNewListingBoost: true })).slice(0, 6);
  const ranked = [...dests].sort((a, b) => b._count.businesses - a._count.businesses);
  const topLabel = txt(c, "topLinkLabel"), topHref = txt(c, "topLinkHref");
  const blogLabel = txt(c, "blogLinkLabel"), blogHref = txt(c, "blogLinkHref");

  return (
    <main>
      <TravelAlerts lang={lang} className="shell mt-6" />
      <Track events={[{ type: "search_impression", businessIds: top.map((b) => b.id), props: { page: "home" } }]} />
      {/* Hero: the range at sunset edge to edge, the words on the darker left so the lit peaks stay clear */}
      <section className="relative isolate flex min-h-[36rem] items-center overflow-hidden bg-pine-950 text-white md:min-h-[38rem]">
        <picture>
          <source media="(max-width: 767px)" srcSet="/hero/mountains-sm.webp" />
          <img src="/hero/mountains.webp" alt="" fetchPriority="high" className="absolute inset-0 -z-20 size-full object-cover" />
        </picture>
        <div className="absolute inset-0 -z-10 bg-pine-950/55 md:bg-transparent md:bg-gradient-to-r md:from-pine-950/90 md:via-pine-950/55 md:to-pine-950/5" />
        <div className="shell py-14 md:py-20">
          <div className="max-w-2xl">
            {txt(c, "heroEyebrow") && <p className="rise flex items-center gap-2 text-sm font-semibold text-orange-300"><MapPin size={16} weight="fill" />{txt(c, "heroEyebrow")}</p>}
            <h1 className="rise mt-4 text-4xl leading-[1.08] font-extrabold tracking-[-0.04em] text-balance md:text-6xl" style={{ "--i": 1 } as React.CSSProperties}>
              {txt(c, "heroTitle")}
            </h1>
            <p className="rise mt-5 max-w-[52ch] text-base leading-relaxed text-pine-50 md:text-lg" style={{ "--i": 2 } as React.CSSProperties}>
              {txt(c, "heroLede")}
            </p>
            <div className="rise mt-8 space-y-4" style={{ "--i": 3 } as React.CSSProperties}>
              <SearchBar big lang={lang} />
              <div className="flex flex-wrap gap-2">
                {cats.filter((c) => c._count.businesses).map((cat) => <Link key={cat.id} href={`/search?q=${encodeURIComponent(cat.name)}`} className="rounded-full border border-white/30 bg-pine-950/40 px-3 py-1.5 text-sm backdrop-blur hover:bg-white hover:text-pine-800">{nm(lang, cat)}</Link>)}
              </div>
            </div>
            {listed.length >= 50 && <dl className="rise mt-10 grid max-w-md grid-cols-3 gap-6 border-t border-white/20 pt-6" style={{ "--i": 4 } as React.CSSProperties}>
              {[[listed.length, "listings"], [dests.length, "destinations"], [cats.length, "categories"]].map(([n, l]) => (
                <div key={l}><dt className="sr-only">{T(l as string)}</dt><dd className="font-mono text-2xl font-semibold tracking-tight">{n}</dd><p className="text-xs text-pine-200">{T(l as string)}</p></div>
              ))}
            </dl>}
          </div>
        </div>
        <a href="https://commons.wikimedia.org/wiki/File:Evening_Panorama_Natadol.jpg" target="_blank" rel="noreferrer" className="absolute right-3 bottom-3 rounded-full bg-pine-950/60 px-2.5 py-1 text-[11px] text-white">Shivam Maini, CC BY 4.0</a>
      </section>

      {/* Categories */}
      <section className="shell space-y-8 py-16">
        <div className="space-y-2">
          {txt(c, "catsEyebrow") && <p className="eyebrow">{txt(c, "catsEyebrow")}</p>}
          <h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl">{txt(c, "catsHeading")}</h2>
        </div>
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-7">
          {cats.map((cat, i) => {
            const I = iconFor(cat.name);
            return (
              <Link key={cat.id} href={`/search?q=${encodeURIComponent(cat.name)}`} className="lift rounded-[1.125rem] border border-gray-200 bg-white px-3 py-5 text-center">
                <span className={`mx-auto mb-3 grid size-[52px] place-items-center rounded-2xl ${i % 2 ? "bg-orange-100 text-orange-600" : "bg-green-50 text-green-600"}`}><I size={26} /></span>
                <h3 className="text-sm font-bold text-pine-800">{nm(lang, cat)}</h3>
                <p className="mt-1 text-[11px] text-gray-500">{cat._count.businesses} {T("listings")}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Destinations: asymmetric bento, busiest first */}
      <section id="destinations" className="scroll-mt-24 bg-snow py-16"><div className="shell space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            {txt(c, "destsEyebrow") && <p className="eyebrow">{txt(c, "destsEyebrow")}</p>}
            <h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl">{txt(c, "destsHeading")}</h2>
          </div>
          {txt(c, "destsIntro") && <p className="max-w-sm text-sm text-gray-500">{txt(c, "destsIntro")}</p>}
        </div>
        <div className="grid auto-rows-[220px] gap-4 md:grid-cols-4">
          {ranked.map((d, i) => (
            <Link key={d.id} href={`/${d.slug}`} style={{ "--i": i } as React.CSSProperties}
              className={`group rise lift relative overflow-hidden rounded-[1.25rem] border border-gray-200 ${i === 0 ? "md:col-span-2 md:row-span-2" : ""} ${i === ranked.length - 1 && ranked.length % 4 === 2 ? "md:col-span-2" : ""}`}>
              {d.hero
                ? <img src={photoUrl(d.hero)} alt="" loading="lazy" className="absolute inset-0 size-full transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.05] object-cover" />
                : <Ridges seed={d.slug} className="absolute inset-0 size-full transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.05]" />}
              <div className="absolute inset-0 bg-gradient-to-t from-pine-950/80 via-pine-950/20 to-transparent" />
              {d.hero && d.heroCredit && <p className="absolute top-3 right-3 max-w-[85%] truncate rounded-full bg-pine-950/60 px-2 py-0.5 text-[10px] text-white">{d.heroCredit}</p>}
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
      </div></section>

      <Sponsored list={sponsored} slot="home" className="shell mt-24" />

      {/* Top rated */}
      <section className="shell mt-24 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            {txt(c, "topEyebrow") && <p className="eyebrow">{txt(c, "topEyebrow")}</p>}
            <h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl">{txt(c, "topHeading")}</h2>
          </div>
          {topLabel && topHref && <Link href={topHref} className="flex items-center gap-1.5 text-sm font-medium text-pine-800 hover:gap-2.5">{topLabel} <ArrowRight size={16} /></Link>}
        </div>
        {top.length
          ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{top.map((b, i) => <BusinessCard key={b.id} b={b} i={i} />)}</div>
          : <NoListings title={T("No listings yet")}>{T("The first approved businesses will show up here.")}</NoListings>}
      </section>

      {/* Why travellers trust the listings: only things the site really does */}
      {!!trust.length && (
        <section className="shell mt-24 space-y-8">
          <div className="max-w-2xl space-y-2">
            {txt(c, "trustEyebrow") && <p className="eyebrow">{txt(c, "trustEyebrow")}</p>}
            <h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl">{txt(c, "trustHeading")}</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {trust.map((item, i) => {
              const Icon = TRUST_ICONS[i % TRUST_ICONS.length];
              return <div key={i} className="rounded-[1.125rem] border border-gray-200 p-6"><Icon size={26} className="text-orange-600" /><h3 className="mt-4 font-bold text-pine-800">{item.a}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{item.b}</p></div>;
            })}
          </div>
        </section>
      )}

      {!!guides.length && (
        <section className="mt-24 bg-snow py-16">
          <div className="shell space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-2">
                {txt(c, "blogEyebrow") && <p className="eyebrow">{txt(c, "blogEyebrow")}</p>}
                {txt(c, "blogHeading") && <h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl">{txt(c, "blogHeading")}</h2>}
              </div>
              {blogLabel && blogHref && <Link href={blogHref} className="flex items-center gap-1.5 text-sm font-bold text-green-600 hover:gap-2.5">{blogLabel} <ArrowRight size={16} /></Link>}
            </div>
            <div className="grid gap-5 md:grid-cols-3">
              {guides.map((g) => (
                <Link key={g.id} href={`/blog/${g.slug}`} className="lift group overflow-hidden rounded-[1.125rem] border border-gray-200 bg-white">
                  {g.image ? <img src={photoUrl(g.image, true)} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" /> : <Ridges seed={g.slug} className="aspect-[16/9] w-full" />}
                  <div className="space-y-2 p-5">
                    {g.destination && <p className="eyebrow">{nm(lang, g.destination)}</p>}
                    <h3 lang={g.lang} className="leading-snug font-bold text-pine-800">{g.title}</h3>
                    <p lang={g.lang} className="line-clamp-2 text-sm text-gray-600">{g.excerpt}</p>
                    <p className="pt-1 text-sm font-bold text-green-600 group-hover:underline">{T("Read more")} →</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* For owners: a hill village edge to edge, the ask on the left, the three promises along the foot */}
      <section className="shell mt-24">
        <div className="relative isolate overflow-hidden rounded-3xl bg-pine-950 text-white">
          <img src="/hero/village.webp" alt="" loading="lazy" className="absolute inset-0 -z-20 size-full object-cover" />
          <div className="absolute inset-0 -z-10 bg-pine-950/75 md:bg-transparent md:bg-gradient-to-r md:from-pine-950/95 md:via-pine-950/70 md:to-pine-950/10" />
          <div className="max-w-2xl space-y-5 p-8 md:p-12 md:pb-16">
            {txt(c, "ownerKicker") && <p className="text-sm font-semibold text-orange-300">{txt(c, "ownerKicker")}</p>}
            <h2 className="text-3xl font-extrabold tracking-[-0.035em] text-balance md:text-5xl md:leading-[1.08]">{txt(c, "ownerHeading")}</h2>
            <div className="flex flex-wrap gap-3 pt-3">
              {txt(c, "ownerPrimaryLabel") && txt(c, "ownerPrimaryHref") && <Link href={txt(c, "ownerPrimaryHref")} className="btn-primary h-12 px-6">{txt(c, "ownerPrimaryLabel")} <ArrowRight size={16} /></Link>}
              {txt(c, "ownerSecondaryLabel") && txt(c, "ownerSecondaryHref") && <Link href={txt(c, "ownerSecondaryHref")} className="btn h-12 border border-white/40 bg-pine-950/30 px-6 text-white backdrop-blur hover:bg-white/15">{txt(c, "ownerSecondaryLabel")}</Link>}
            </div>
          </div>
          {!!promises.length && (
            <ol className="grid divide-y divide-white/15 border-t border-white/15 bg-pine-950/80 backdrop-blur md:grid-cols-3 md:divide-x md:divide-y-0">
              {promises.map((t, i) => {
                const Icon = PROMISE_ICONS[i % PROMISE_ICONS.length];
                return <li key={i} className="flex gap-3 px-8 py-5 text-sm leading-relaxed text-pine-50"><Icon size={22} className="shrink-0 text-orange-300" /><span>{t}</span></li>;
              })}
            </ol>
          )}
          <a href="https://commons.wikimedia.org/wiki/File:Village_life.jpg" target="_blank" rel="noreferrer" className="absolute top-3 right-3 rounded-full bg-pine-950/60 px-2.5 py-1 text-[11px]">Harish Nachimuthu, CC BY-SA 3.0</a>
        </div>
      </section>
    </main>
  );
}
