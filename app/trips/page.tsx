import Link from "next/link";
import { Suitcase } from "@phosphor-icons/react/dist/ssr";
import { getLang } from "@/lib/lang";
import { nm } from "@/lib/i18n";
import { requireUser } from "@/lib/session";
import { myTrips } from "@/lib/trips";
import { deleteTrip, removeFromTrip, renameTrip } from "./actions";
export const dynamic = "force-dynamic";
export const metadata = { title: "My trips", robots: { index: false } };

export default async function Trips({ searchParams }: { searchParams: Promise<{ msg?: string; cat?: string }> }) {
  const u = await requireUser("/trips");
  const [{ msg, cat }, all, lang] = await Promise.all([searchParams, myTrips(u.id), getLang()]);
  // TRV-03: narrow the saved listings to one category
  const cats = [...new Map(all.flatMap((t) => t.items.flatMap((i) => (i.category ? [[i.category.slug, i.category] as const] : [])))).values()];
  const trips = cat ? all.map((t) => ({ ...t, items: t.items.filter((i) => i.category?.slug === cat) })) : all;
  return (
    <main className="shell max-w-3xl space-y-8 py-10">
      <div className="space-y-2"><p className="eyebrow">Your account</p><h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.035em] md:text-4xl">My trips</h1>
        <p className="text-sm text-gray-600">Group the places you like into trips, e.g. “Chopta - Dec 2026”. Use “Save to a trip” on any listing or destination page.</p></div>
      {msg && <p role="status" className="notice">{msg}</p>}
      {cats.length > 1 && <nav aria-label="Category" className="flex flex-wrap gap-2">
        <Link href="/trips" aria-current={!cat ? "page" : undefined} className={`chip ${!cat ? "bg-ink text-white" : ""}`}>All</Link>
        {cats.map((c) => <Link key={c.slug} href={`/trips?cat=${c.slug}`} aria-current={cat === c.slug ? "page" : undefined} className={`chip ${cat === c.slug ? "bg-ink text-white" : ""}`}>{nm(lang, c)}</Link>)}</nav>}
      {trips.map((t) => (
        <section key={t.id} id={`trip-${t.id}`} className="space-y-3 rounded-[1.25rem] border border-gray-200/80 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <form action={renameTrip} className="flex gap-2"><input type="hidden" name="id" value={t.id} />
              <input name="name" defaultValue={t.name} maxLength={60} aria-label="Trip name" className="input h-9 font-semibold" /><button className="btn-ghost h-9 px-3">Rename</button></form>
            <form action={deleteTrip}><input type="hidden" name="id" value={t.id} /><button className="text-sm text-red-700 hover:underline">Delete trip</button></form>
          </div>
          {t.items.length ? <ul className="divide-y divide-gray-200 text-sm">{t.items.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 py-2.5">
              {i.entry ? <div><Link href={i.entry.href} className="font-medium hover:underline">{nm(lang, i.entry)}</Link>
                <p className="text-xs text-gray-500">{i.kind === "business" ? i.entry.where : "Destination"}</p></div>
                : <span className="text-gray-400">No longer available</span>}
              <form action={removeFromTrip}><input type="hidden" name="tripId" value={t.id} /><input type="hidden" name="id" value={i.id} /><button className="text-xs text-gray-500 hover:text-ink hover:underline">Remove</button></form>
            </li>))}</ul>
            : <p className="text-sm text-gray-500">Nothing saved in this trip yet.</p>}
        </section>
      ))}
      {!trips.length && <p className="flex items-center gap-2 rounded-[1.25rem] border border-dashed border-gray-300 p-6 text-sm text-gray-500"><Suitcase size={18} />No trips yet. Open a listing or destination and tap “Save to a trip”.</p>}
    </main>
  );
}
