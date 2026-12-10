import Link from "@/components/L";
import Ridges from "@/components/Ridges";
import SearchBar from "@/components/SearchBar";
import { db } from "@/lib/db";

// SEO-10: a useful 404 with search and popular destinations
export default async function NotFound() {
  const dests = await db.destination.findMany({ where: { published: true } });
  return (
    <main className="shell grid items-center gap-12 py-16 md:grid-cols-[1.1fr_1fr] md:py-24">
      <div className="space-y-6">
        <p className="eyebrow">404 · off the trail</p>
        <h1 className="text-pine-800 text-4xl font-extrabold tracking-[-0.035em] md:text-5xl">This path doesn&apos;t go anywhere.</h1>
        <p className="max-w-[50ch] text-gray-600">The page may have moved, or the listing was taken down. Search instead, or pick a destination.</p>
        <SearchBar />
        <div className="flex flex-wrap gap-2">{dests.map((d) => <Link key={d.id} href={`/${d.slug}`} className="chip">{d.name}</Link>)}</div>
      </div>
      <div className="hidden aspect-square overflow-hidden rounded-[2rem] border border-gray-200/80 md:block"><Ridges seed="lost-404" animate className="size-full" /></div>
    </main>
  );
}
