import Link from "@/components/L";
import { notFound } from "next/navigation";
import { cache } from "react";
import BusinessCard, { cardInclude, NoListings } from "@/components/BusinessCard";
import JsonLd, { breadcrumbs } from "@/components/JsonLd";
import PageHead from "@/components/PageHead";
import TravelAlerts from "@/components/TravelAlerts";
import Track from "@/components/Track";
import Sponsored from "@/components/Sponsored";
import { placed } from "@/lib/placements";
import { db } from "@/lib/db";
import CategoryFaqs from "@/components/CategoryFaqs";
import { follow } from "@/lib/redirects";
import { currentUser } from "@/lib/session";
import { MIN_INDEXABLE, score } from "@/lib/enquiry";
import { getLang } from "@/lib/lang";
import { nm, tr } from "@/lib/i18n";
import { alternates } from "@/lib/langurl";
export const dynamic = "force-dynamic";

const load = cache(async (dest: string, cat: string) => {
  const [d, c] = await Promise.all([db.destination.findUnique({ where: { slug: dest } }), db.category.findUnique({ where: { slug: cat } })]);
  if (!d || !c || (!d.published && !(await currentUser())?.isAdmin)) return null;
  const list = await db.business.findMany({ where: { status: "approved", categoryId: c.id, OR: [{ destinationId: d.id }, { alsoIn: { some: { id: d.id } } }] }, include: cardInclude });
  return { d, c, list: list.sort((a, b) => score(b) - score(a)) };
});

type P = { params: Promise<{ destination: string; category: string }> };

export async function generateMetadata({ params }: P) {
  const p = await params, r = await load(p.destination, p.category);
  if (!r) return {};
  const lang = await getLang(), hi = lang === "hi";
  return {
    title: hi ? `${nm(lang, r.d)} में ${nm(lang, r.c)}: ${r.list.length} लिस्टिंग, व्हाट्सऐप पर पूछें` : `${r.c.name} in ${r.d.name}: ${r.list.length} listing${r.list.length === 1 ? "" : "s"}, Enquire on WhatsApp`,
    description: hi ? `${nm(lang, r.d)} में ${r.list.length} ${nm(lang, r.c)} की रेटिंग और कीमत के साथ तुलना करें। सीधे कॉल करें या व्हाट्सऐप पर पूछें।` : `Compare ${r.list.length} ${r.c.name.toLowerCase()} in ${r.d.name} with ratings and prices. Call or enquire on WhatsApp directly.`,
    alternates: alternates(lang, `/${r.d.slug}/${r.c.slug}`), // filtered variants canonicalise here (SEO-08)
    robots: { index: r.list.length >= MIN_INDEXABLE, follow: true },
  };
}

export default async function DestinationCategory({ params }: P) {
  const p = await params, r = await load(p.destination, p.category);
  if (!r) { await follow(`/${p.destination}/${p.category}`); notFound(); }
  const lang = await getLang(), T = (s: string) => tr(lang, s), dn = nm(lang, r.d), cn = nm(lang, r.c);
  const crumbs: [string, string][] = [[T("Home"), "/"], [dn, `/${r.d.slug}`], [cn, `/${r.d.slug}/${r.c.slug}`]];
  const sponsored = await placed("category", { destinationId: r.d.id, categoryId: r.c.id }), list = r.list.filter((b) => !sponsored.some((s) => s.id === b.id));
  return (
    <main className="shell">
      <TravelAlerts destinationId={r.d.id} lang={lang} className="mt-6" />
      <JsonLd data={breadcrumbs(crumbs)} />
      <Track events={[{ type: "destination_view", destinationId: r.d.id, props: { category: r.c.slug } }, { type: "search_impression", businessIds: list.map((b) => b.id), props: { page: "category" } }]} />
      <PageHead crumbs={crumbs} eyebrow={lang === "hi" ? `${r.list.length} लिस्टिंग` : `${r.list.length} listing${r.list.length === 1 ? "" : "s"}`} title={lang === "hi" ? `${dn} में ${cn}` : `${r.c.name} in ${r.d.name}`}>
        <p className="max-w-[60ch] text-gray-600">{T("Sorted by rating. Message any of them on WhatsApp to check dates and prices.")}</p>
      </PageHead>
      <Sponsored list={sponsored} slot="category" className="mb-10" />
      {r.list.length
        ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{list.map((b, i) => <BusinessCard key={b.id} b={b} i={i} />)}</div>
        : <NoListings title={`No ${r.c.name.toLowerCase()} in ${r.d.name} yet`}><Link href={`/${r.d.slug}`} className="font-medium text-pine-700 underline">See everything in {r.d.name}</Link> or <Link href="/register" className="font-medium text-pine-700 underline">list yours</Link>.</NoListings>}
      <CategoryFaqs lang={lang} place={dn} kind={cn} list={r.list} />
    </main>
  );
}
