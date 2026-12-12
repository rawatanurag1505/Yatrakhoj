import Link from "@/components/L";
import { kmBetween } from "@/lib/attributes";
import { db } from "@/lib/db";
import { rows } from "@/lib/destination";
import { type Lang, nm, tr } from "@/lib/i18n";

const RADIUS = 10; // km
type B = { id: number; destinationId: number; lat: number | null; lng: number | null; hiddenPlaces: string; destination: { lat: number; lng: number; places: string; slug: string } };

// PROF-11 / MAP-06: the destination's places to visit (the owner can hide any) and other listings close by
export default async function Nearby({ b, lang }: { b: B; lang: Lang }) {
  const here = b.lat != null && b.lng != null ? { lat: b.lat, lng: b.lng } : b.destination;
  const others = await db.business.findMany({ where: { status: "approved", destinationId: b.destinationId, id: { not: b.id } }, select: { id: true, slug: true, name: true, nameHi: true, lat: true, lng: true, category: { select: { name: true, nameHi: true } } } });
  // listings without a pin sit at the destination centre, so their distance isn't shown
  const near = others.map((o) => ({ ...o, km: o.lat != null && o.lng != null ? kmBetween(here, { lat: o.lat, lng: o.lng }) : null })).filter((o) => o.km === null || o.km <= RADIUS).sort((a, z) => (a.km ?? RADIUS) - (z.km ?? RADIUS)).slice(0, 6);
  const hidden = new Set(b.hiddenPlaces.split("\n"));
  const places = rows(b.destination.places).map(([p]) => { const k = p.indexOf(":"); return { name: (k > 0 ? p.slice(0, k) : p).trim(), why: k > 0 ? p.slice(k + 1).trim() : "" }; }).filter((p) => !hidden.has(p.name));
  if (!near.length && !places.length) return null;
  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-extrabold tracking-[-0.03em] text-pine-800">{tr(lang, "Nearby")}</h2>
      {!!places.length && <ul className="grid gap-3 sm:grid-cols-2">{places.map((p) => <li key={p.name} className="rounded-[1.125rem] border border-gray-200 p-4 text-sm"><b className="block text-pine-800">{p.name}</b>{p.why && <span className="text-gray-600">{p.why}</span>}</li>)}</ul>}
      {!!near.length && <ul className="divide-y divide-gray-200 rounded-[1.125rem] border border-gray-200 text-sm">{near.map((o) => (
        <li key={o.id} className="flex items-center justify-between gap-3 p-3"><Link href={`/business/${o.slug}`} className="font-bold text-pine-800 hover:underline">{nm(lang, o)}</Link>
          <span className="text-gray-500">{nm(lang, o.category)}{o.km != null && ` · ${o.km < 1 ? "under 1" : o.km.toFixed(1)} km`}</span></li>))}</ul>}
    </section>
  );
}
