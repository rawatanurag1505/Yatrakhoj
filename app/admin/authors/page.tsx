import { Plus } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import Section from "@/components/Section";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { photoUrl } from "@/lib/photos";
export const dynamic = "force-dynamic";
export const metadata = { title: "Authors" };

export default async function Authors() {
  await requireAdmin("posts");
  const authors = await db.author.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { posts: true } } } });
  return (
    <div className="space-y-6">
      <PageHeader title="Authors" sub="The writers shown on blog articles: name, photo, short bio and social links.">
        <Link href="/admin/posts" className="btn h-10 border border-gray-300 bg-white px-4 text-gray-700">Back to posts</Link>
        <Link href="/admin/authors/new" className="btn-primary h-10 px-4"><Plus size={16} />New author</Link>
      </PageHeader>
      <Section title="Authors" count={authors.length} empty="No authors yet. Add the first one with New author.">
        {authors.map((a) => (
          <div key={a.id} className="flex items-center gap-4 py-3">
            {a.photo ? <img src={photoUrl(a.photo, true)} alt="" className="size-12 rounded-full object-cover" /> : <span aria-hidden className="grid size-12 place-items-center rounded-full bg-pine-100 font-bold text-pine-800">{a.name[0]}</span>}
            <div className="min-w-0 flex-1"><Link href={`/admin/authors/${a.id}`} className="font-semibold break-words text-pine-900 underline-offset-2 hover:underline">{a.name}</Link>
              <p className="line-clamp-1 text-xs text-gray-500">{a.bio || "No bio yet"}</p></div>
            <p className="text-xs text-gray-500">{a._count.posts} article{a._count.posts === 1 ? "" : "s"}</p>
          </div>
        ))}
      </Section>
    </div>
  );
}
