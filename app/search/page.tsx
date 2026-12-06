import Link from "@/components/L";
import BusinessCard, { cardInclude, NoListings } from "@/components/BusinessCard";
import SearchBar from "@/components/SearchBar";
import Track from "@/components/Track";
import Sponsored from "@/components/Sponsored";
import { placed } from "@/lib/placements";
import { db } from "@/lib/db";
import { score } from "@/lib/enquiry";
import { getLang } from "@/lib/lang";
import { nm, tr } from "@/lib/i18n";
export const dynamic = "force-dynamic";
export const metadata = { title: "Search", robots: { index: false, follow: true } }; // SEO-08
export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim(), lang = await getLang(), T = (s: string) => tr(lang, s);
  const words = q.split(/\s+/).filter((w) => w.length > 1 && !["near", "in", "the"].includes(w.toLowerCase()));
  // every word must match name, category, destination or locality (DEST-11; SQLite LIKE is case-insensitive for ASCII)
  const [list, dests] = await Promise.all([
    db.business.findMany({
      where: { status: "approved", AND: words.map((w) => ({ OR: [{ name: { contains: w } }, { nameHi: { contains: w } }, { category: { name: { contains: w } } }, { category: { nameHi: { contains: w } } }, { destination: { name: { contains: w } } }, { destination: { nameHi: { contains: w } } }, { locality: { name: { contains: w } } }, { locality: { nameHi: { contains: w } } }] })) },
      include: cardInclude,
    }),
    db.destination.findMany(),
  ]);
  list.sort((a, b) => score(b) - score(a));
  // only listings that match the query can take the search slot
  const sponsored = q ? await placed("search", { among: list.map((b) => b.id) }) : [], organic = list.filter((b) => !sponsored.some((s) => s.id === b.id));
  return (
    <main className="shell space-y-8 pt-8 md:pt-12">
      <Track events={[{ type: "search_performed", props: { q: q.slice(0, 100), results: list.length } }, { type: "search_impression", businessIds: organic.map((b) => b.id), props: { page: "search" } }]} />
      <div className="max-w-2xl space-y-4">
        <SearchBar q={q} lang={lang} />
        <p className="text-sm text-gray-500" aria-live="polite">
          {q ? <><span className="font-mono text-ink">{list.length}</span> result{list.length === 1 ? "" : "s"} for “{q}”</> : <>All <span className="font-mono text-ink">{list.length}</span> listings</>}
        </p>
      </div>
      <Sponsored list={sponsored} slot="search" />
      {list.length
        ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{organic.map((b, i) => <BusinessCard key={b.id} b={b} i={i} />)}</div>
        : <NoListings title={`Nothing matches “${q}”`}>
            <p>{T("Try fewer words, or browse a destination:")}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">{dests.map((d) => <Link key={d.id} href={`/${d.slug}`} className="chip">{nm(lang, d)}</Link>)}</div>
          </NoListings>}
    </main>
  );
}
