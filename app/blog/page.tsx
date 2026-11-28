import Link from "next/link";
import PageHead from "@/components/PageHead";
import { indexFor } from "@/lib/blog";
import { nm } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const hi = (await getLang()) === "hi";
  return { title: hi ? "यात्रा गाइड और लेख" : "Travel guides and articles", alternates: { canonical: "/blog" } };
}

export default async function Blog() {
  const lang = await getLang(), posts = await indexFor(lang), hi = lang === "hi";
  return (
    <main className="shell">
      <PageHead crumbs={[[hi ? "होम" : "Home", "/"], [hi ? "यात्रा गाइड" : "Travel guides", "/blog"]]} title={hi ? "यात्रा गाइड और लेख" : "Travel guides and articles"}>
        <p className="max-w-[60ch] text-gray-600">{hi ? "गढ़वाल यात्रा के लिए स्थानीय जानकारी।" : "Local knowledge for the Garhwal yatra circuit."}</p>
      </PageHead>
      {posts.length ? (
        <ul className="grid gap-5 pb-10 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((p) => (
            <li key={p.id}>
              <Link href={`/blog/${p.slug}`} className="lift block h-full space-y-2 rounded-[1.5rem] border border-gray-200/80 bg-white p-6">
                {p.destination && <p className="eyebrow">{nm(lang, p.destination)}</p>}
                <h2 lang={p.lang} className="text-lg leading-snug font-semibold tracking-tight">{p.title}</h2>
                <p lang={p.lang} className="line-clamp-3 text-sm text-gray-600">{p.excerpt}</p>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="py-16 text-center text-gray-500">{hi ? "लेख जल्द आ रहे हैं।" : "Articles are coming soon."}</p>}
    </main>
  );
}
