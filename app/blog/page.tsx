import Link from "next/link";
import PageHead from "@/components/PageHead";
import Ridges from "@/components/Ridges";
import { indexFor } from "@/lib/blog";
import { nm } from "@/lib/i18n";
import { photoUrl } from "@/lib/photos";
import { getLang } from "@/lib/lang";
export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const hi = (await getLang()) === "hi";
  return { title: hi ? "यात्रा गाइड और लेख" : "Travel guides and articles", alternates: { canonical: "/blog" } };
}

export default async function Blog({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const lang = await getLang(), all = await indexFor(lang), hi = lang === "hi", { type } = await searchParams;
  const kinds = [...new Set(all.map((p) => p.kind))], posts = type && kinds.includes(type) ? all.filter((p) => p.kind === type) : all;
  return (
    <main className="shell">
      <PageHead crumbs={[[hi ? "होम" : "Home", "/"], [hi ? "यात्रा गाइड" : "Travel guides", "/blog"]]} title={hi ? "यात्रा गाइड और लेख" : "Travel guides and articles"}>
        <p className="max-w-[60ch] text-gray-600">{hi ? "गढ़वाल यात्रा के लिए स्थानीय जानकारी।" : "Local knowledge for the Garhwal yatra circuit."}</p>
      </PageHead>
      {kinds.length > 1 && <nav aria-label={hi ? "लेख के प्रकार" : "Article types"} className="mb-6 flex flex-wrap gap-2">
        {["", ...kinds].map((k) => <Link key={k} href={k ? `/blog?type=${encodeURIComponent(k)}` : "/blog"} aria-current={(type ?? "") === k ? "page" : undefined} className={`chip ${(type ?? "") === k ? "border-pine-700 bg-pine-50" : ""}`}>{k || (hi ? "सभी" : "All")}</Link>)}</nav>}
      {posts.length ? (
        <ul className="grid gap-5 pb-10 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((p) => (
            <li key={p.id}>
              <Link href={`/blog/${p.slug}`} className="lift group block h-full overflow-hidden rounded-[1.125rem] border border-gray-200 bg-white">
                {p.image ? <img src={photoUrl(p.image, true)} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" /> : <Ridges seed={p.slug} className="aspect-[16/9] w-full" />}
                <div className="space-y-2 p-5">
                  {p.destination && <p className="eyebrow">{nm(lang, p.destination)}</p>}
                  <h2 lang={p.lang} className="text-lg leading-snug font-bold tracking-tight text-pine-800">{p.title}</h2>
                  <p lang={p.lang} className="line-clamp-3 text-sm text-gray-600">{p.excerpt}</p>
                  <p className="pt-1 text-sm font-bold text-green-600 group-hover:underline">{hi ? "गाइड पढ़ें →" : "Read the guide →"}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="py-16 text-center text-gray-500">{hi ? "लेख जल्द आ रहे हैं।" : "Articles are coming soon."}</p>}
    </main>
  );
}
