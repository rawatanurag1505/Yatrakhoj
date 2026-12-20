import StatusPill from "@/components/StatusPill";
import Section from "@/components/Section";
import { Plus } from "@phosphor-icons/react/dist/ssr";
import PageHeader from "@/components/PageHeader";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";
export const metadata = { title: "Posts" };

export default async function Posts({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  await requireAdmin("posts");
  const [sp, posts] = await Promise.all([searchParams, db.post.findMany({ orderBy: { id: "desc" }, include: { translation: true, translationOf: true } })]);
  const now = new Date(), state = (p: { status: string; publishedAt: Date | null }) => (p.status === "review" ? "under_review" : p.status !== "published" ? "draft" : p.publishedAt! > now ? "scheduled" : "published");
  return (
    <div className="space-y-6">
      <PageHeader title="Posts" sub="Guides and news for travellers, in English with an optional Hindi version.">
        <Link href="/admin/authors" className="btn h-10 border border-gray-300 bg-white px-4 text-gray-700">Authors</Link>
        <Link href="/admin/posts/new" className="btn-primary h-10 px-4"><Plus size={16} />New post</Link>
      </PageHeader>
      {sp.err && <p role="alert" className="notice border-red-200 bg-red-50 text-red-800">{sp.err}</p>}
      <Section title="Posts" count={posts.length} empty="No posts yet. Write the first one with New post.">
        {posts.map((p) => (
          <div key={p.id} className="grid items-center gap-x-4 gap-y-1 py-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="min-w-0"><Link href={`/admin/posts/${p.id}`} className="font-semibold break-words text-pine-900 underline-offset-2 hover:underline">{p.title}</Link>
              <p className="text-xs text-gray-500">{p.lang === "hi" ? "Hindi" : "English"}{p.translationOf ? ` version of #${p.translationOf.id}` : ""}</p></div>
            <div><StatusPill status={state(p)} /></div>
            <p className="text-xs text-gray-500">{p.lang !== "en" ? "" : p.translation ? <>Hindi <Link href={`/admin/posts/${p.translation.id}`} className="underline">#{p.translation.id}</Link>, {state(p.translation).replace("_", " ")}</> : "No Hindi version"}</p>
          </div>
        ))}
      </Section>
    </div>
  );
}
