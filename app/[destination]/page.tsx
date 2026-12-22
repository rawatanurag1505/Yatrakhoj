import Link from "@/components/L";
import { notFound } from "next/navigation";
import { cache } from "react";
import BusinessCard, { NoListings } from "@/components/BusinessCard";
import { coords } from "@/lib/places";
import JsonLd, { breadcrumbs } from "@/components/JsonLd";
import PageHead from "@/components/PageHead";
import SaveToTrip from "@/components/SaveToTrip";
import Ridges from "@/components/Ridges";
import BoundaryMap from "@/components/BoundaryMap";
import DestinationGuide from "@/components/DestinationGuide";
import Track from "@/components/Track";
import TravelAlerts from "@/components/TravelAlerts";
import Sponsored from "@/components/Sponsored";
import { placed, placedIds } from "@/lib/placements";
import { db } from "@/lib/db";
import { follow } from "@/lib/redirects";
import { photoUrl } from "@/lib/photos";
import { currentUser } from "@/lib/session";
import { organicOnly, rankInclude, rankList, rankingConfig } from "@/lib/ranking";
import { getLang } from "@/lib/lang";
import { nm, ov, tr } from "@/lib/i18n";
import { alternates } from "@/lib/langurl";
export const dynamic = "force-dynamic";

// DEST-08: a draft destination is only visible to admins. BIZ-05: listings based elsewhere that also serve it are included.
const load = cache(async (slug: string) => {
  const d = await db.destination.findUnique({ where: { slug }, include: { localities: { orderBy: { name: "asc" } } } });
  if (!d || (!d.published && !(await currentUser())?.isAdmin)) return null;
  const [businesses, cfg] = await Promise.all([
    db.business.findMany({ where: { status: "approved", OR: [{ destinationId: d.id }, { alsoIn: { some: { id: d.id } } }] }, include: rankInclude }),
    rankingConfig(),
  ]);
  return { ...d, businesses, cfg };
});

export async function generateMetadata({ params }: { params: Promise<{ destination: string }> }) {
  const d = await load((await params).destination);
  if (!d) return {};
  const lang = await getLang();
  const m = lang === "hi"
    ? { title: `${nm(lang, d)} यात्रा गाइड: होटल, टैक्सी, ट्रेक और सुझाव`, description: ov(lang, d).slice(0, 160), alternates: alternates(lang, `/${d.slug}`), openGraph: { locale: "hi_IN" } }
    : {
      title: `${d.name} Travel Guide: Hotels, Taxi, Treks and Tips`,
      description: `${d.overview} Find trusted local stays, taxis, treks and guides in ${d.name} and enquire on WhatsApp.`.slice(0, 160),
      alternates: alternates(lang, `/${d.slug}`),
    };
  // DEST-08: SEO overrides, and drafts stay out of search engines
  return { ...m, ...(d.metaTitle && { title: d.metaTitle }), ...(d.metaDescription && { description: d.metaDescription }), ...(!d.published && { robots: { index: false } }) };
}

export default async function Destination({ params, searchParams }: { params: Promise<{ destination: string }>; searchParams: Promise<{ area?: string }> }) {
  const d = await load((await params).destination), { area } = await searchParams;
  if (!d) { await follow(`/${(await params).destination}`); notFound(); }
  const lang = await getLang(), T = (s: string) => tr(lang, s), dn = nm(lang, d);
  const [sponsored, paidIds] = await Promise.all([placed("destination", { destinationId: d.id }), placedIds("destination", { destinationId: d.id })]);
  // RANK-01: sponsored listings stay out of organic scoring; rank only the organic candidates for this view
  const all = d.businesses, organic = organicOnly(all, paidIds.map((id) => ({ id })));
  // DEST-11: ?area= narrows to one locality (a filter, not a page: canonical stays /<destination>)
  const loc = d.localities.find((l) => l.slug === area), areas = d.localities.filter((l) => organic.some((b) => b.localityId === l.id));
  const list = await rankList(organic.filter((b) => !loc || b.localityId === loc.id), { destination: { id: d.id, slug: d.slug, lat: d.lat, lng: d.lng } }, { cfg: d.cfg, applyNewListingBoost: true });
  const cats = [...all.reduce((m, b) => m.set(b.category.slug, { ...b.category, n: (m.get(b.category.slug)?.n ?? 0) + 1 }), new Map<string, { slug: string; name: string; nameHi: string | null; n: number }>()).values()];
  return (
    <main className="shell">
      <TravelAlerts destinationId={d.id} lang={lang} className="mt-6" />
      <JsonLd data={{ "@type": "TouristDestination", name: d.name, description: d.overview, geo: { "@type": "GeoCoordinates", latitude: d.lat, longitude: d.lng } }} />
      <JsonLd data={breadcrumbs([["Home", "/"], [d.name, `/${d.slug}`]])} />
      <Track events={[{ type: "destination_view", destinationId: d.id }, { type: "search_impression", businessIds: list.map((b) => b.id), props: { page: "destination" } }]} />
      <div className="grid items-end gap-8 lg:grid-cols-[1.3fr_1fr]">
        <PageHead crumbs={[[T("Home"), "/"], [dn, `/${d.slug}`]]} eyebrow={coords(d.lat, d.lng)} title={lang === "hi" ? `${dn} यात्रा गाइड` : `${d.name} travel guide`}>
          <p className="max-w-[60ch] text-base leading-relaxed text-gray-600 md:text-lg">{ov(lang, d)}</p>
          <p className="text-xs text-gray-500">{T("Last updated")} {d.updatedAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
          <SaveToTrip kind="destination" refId={d.id} back={`/${d.slug}`} />
        </PageHead>
        {/* MAP-09: the real boundary when an admin has added one (also on phones, since it's information); else the illustration */}
        <div className={`rise relative mb-10 aspect-[16/10] overflow-hidden rounded-[1.75rem] border border-gray-200/80 ${d.boundary || d.hero ? "bg-white" : "hidden lg:block"}`} style={{ "--i": 2 } as React.CSSProperties}>
          {d.boundary ? <BoundaryMap name={dn} lat={d.lat} lng={d.lng} boundary={d.boundary} source={d.boundarySource} /> : d.hero ? <img src={photoUrl(d.hero)} alt={dn} className="size-full object-cover" /> : <Ridges seed={d.slug} animate className="size-full" />}
          {!d.boundary && d.hero && d.heroCredit && <a href={d.heroSource ?? undefined} target="_blank" rel="noreferrer" className="absolute top-3 right-3 max-w-[80%] truncate rounded-full bg-pine-950/60 px-2.5 py-1 text-[11px] text-white">{d.heroCredit}</a>}
          <span className="absolute bottom-4 left-5 rounded-full bg-white/80 px-3 py-1 font-mono text-[11px] text-gray-700 backdrop-blur">{all.length} {lang === "hi" ? "यहाँ सूचीबद्ध" : "listed here"}</span>
        </div>
      </div>
      {!!cats.length && (
        <nav aria-label="Categories" className="-mx-4 mb-8 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
          {cats.map((c) => <Link key={c.slug} href={`/${d.slug}/${c.slug}`} className="chip shrink-0">{nm(lang, c)}<span className="font-mono text-xs text-gray-400">{c.n}</span></Link>)}
        </nav>
      )}
      {!!areas.length && (
        <nav aria-label={lang === "hi" ? "इलाक़े" : "Localities"} className="-mx-4 -mt-4 mb-8 flex items-center gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
          <span className="shrink-0 text-xs text-gray-500">{lang === "hi" ? "इलाक़ा" : "Area"}</span>
          <Link href={`/${d.slug}`} aria-current={!loc ? "page" : undefined} className={`chip shrink-0 ${!loc ? "bg-ink text-white" : ""}`}>{lang === "hi" ? "सभी" : "All"}</Link>
          {areas.map((l) => <Link key={l.id} href={`/${d.slug}?area=${l.slug}`} aria-current={loc?.id === l.id ? "page" : undefined} className={`chip shrink-0 ${loc?.id === l.id ? "bg-ink text-white" : ""}`}>{nm(lang, l)}</Link>)}
        </nav>
      )}
      <Sponsored list={sponsored} slot="destination" className="mb-10" />
      <h2 className="mb-5 text-xl font-semibold tracking-tight">{lang === "hi" ? `${loc ? `${nm(lang, loc)}, ` : ""}${dn} के स्थानीय व्यवसाय` : `Local businesses in ${loc ? `${loc.name}, ` : ""}${d.name}`}</h2>
      {all.length
        ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{list.map((b, i) => <BusinessCard key={b.id} b={b} i={i} />)}</div>
        : <NoListings title={`Nothing listed in ${d.name} yet`}>Run a stay, taxi or guide service here? <Link href="/register" className="font-medium text-pine-700 underline">List it free</Link>.</NoListings>}
      <DestinationGuide d={d} lang={lang} />
    </main>
  );
}
