import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import BusinessCard, { cardInclude, NoListings } from "@/components/BusinessCard";
import { coords } from "@/components/DestinationMap";
import JsonLd, { breadcrumbs } from "@/components/JsonLd";
import PageHead from "@/components/PageHead";
import Ridges from "@/components/Ridges";
import Track from "@/components/Track";
import Sponsored from "@/components/Sponsored";
import { placed } from "@/lib/placements";
import { db } from "@/lib/db";
import { score } from "@/lib/enquiry";
export const dynamic = "force-dynamic";

const load = cache((slug: string) =>
  db.destination.findUnique({ where: { slug }, include: { businesses: { where: { status: "approved" }, include: cardInclude } } }));

export async function generateMetadata({ params }: { params: Promise<{ destination: string }> }) {
  const d = await load((await params).destination);
  if (!d) return {};
  return {
    title: `${d.name} Travel Guide: Hotels, Taxi, Treks and Tips`,
    description: `${d.overview} Find trusted local stays, taxis, treks and guides in ${d.name} and enquire on WhatsApp.`.slice(0, 160),
    alternates: { canonical: `/${d.slug}` },
  };
}

export default async function Destination({ params }: { params: Promise<{ destination: string }> }) {
  const d = await load((await params).destination);
  if (!d) notFound();
  const sponsored = await placed("destination", { destinationId: d.id });
  const all = d.businesses.sort((a, b) => score(b) - score(a)), list = all.filter((b) => !sponsored.some((s) => s.id === b.id));
  const cats = [...all.reduce((m, b) => m.set(b.category.slug, { ...b.category, n: (m.get(b.category.slug)?.n ?? 0) + 1 }), new Map<string, { slug: string; name: string; n: number }>()).values()];
  return (
    <main className="shell">
      <JsonLd data={{ "@type": "TouristDestination", name: d.name, description: d.overview, geo: { "@type": "GeoCoordinates", latitude: d.lat, longitude: d.lng } }} />
      <JsonLd data={breadcrumbs([["Home", "/"], [d.name, `/${d.slug}`]])} />
      <Track events={[{ type: "destination_view", destinationId: d.id }, { type: "search_impression", businessIds: list.map((b) => b.id), props: { page: "destination" } }]} />
      <div className="grid items-end gap-8 lg:grid-cols-[1.3fr_1fr]">
        <PageHead crumbs={[["Home", "/"], [d.name, `/${d.slug}`]]} eyebrow={coords(d.lat, d.lng)} title={`${d.name} travel guide`}>
          <p className="max-w-[60ch] text-base leading-relaxed text-gray-600 md:text-lg">{d.overview}</p>
        </PageHead>
        <div className="rise relative mb-10 hidden aspect-[16/10] overflow-hidden rounded-[1.75rem] border border-gray-200/80 lg:block" style={{ "--i": 2 } as React.CSSProperties}>
          <Ridges seed={d.slug} animate className="size-full" />
          <span className="absolute bottom-4 left-5 rounded-full bg-white/80 px-3 py-1 font-mono text-[11px] text-gray-700 backdrop-blur">{all.length} listed here</span>
        </div>
      </div>
      {!!cats.length && (
        <nav aria-label="Categories" className="-mx-4 mb-8 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
          {cats.map((c) => <Link key={c.slug} href={`/${d.slug}/${c.slug}`} className="chip shrink-0">{c.name}<span className="font-mono text-xs text-gray-400">{c.n}</span></Link>)}
        </nav>
      )}
      <Sponsored list={sponsored} slot="destination" className="mb-10" />
      <h2 className="mb-5 text-xl font-semibold tracking-tight">Local businesses in {d.name}</h2>
      {all.length
        ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{list.map((b, i) => <BusinessCard key={b.id} b={b} i={i} />)}</div>
        : <NoListings title={`Nothing listed in ${d.name} yet`}>Run a stay, taxi or guide service here? <Link href="/register" className="font-medium text-pine-700 underline">List it free</Link>.</NoListings>}
    </main>
  );
}
