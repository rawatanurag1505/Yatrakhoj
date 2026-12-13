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
  const now = new Date(), state = (p: { status: string; publishedAt: Date | null }) => (p.status === "review" ? "In review" : p.status !== "published" ? "Draft" : p.publishedAt! > now ? "Scheduled" : "Published");
  return (
    <div className="space-y-6">
      <PageHeader title="Posts"><Link href="/admin/posts/new" className="btn-primary h-10"><Plus size={16} />New post</Link></PageHeader>
      {sp.err && <p role="alert" className="notice border-red-200 bg-red-50 text-red-800">{sp.err}</p>}
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-gray-500 uppercase"><tr><th className="py-2">Title</th><th>Language</th><th>Status</th><th>Hindi version</th></tr></thead>
        <tbody>{posts.map((p) => (
          <tr key={p.id} className="border-t border-gray-200">
            <td className="py-2"><Link href={`/admin/posts/${p.id}`} className="font-medium underline">{p.title}</Link></td>
            <td>{p.lang === "hi" ? "Hindi" : "English"}{p.translationOf ? ` (of #${p.translationOf.id})` : ""}</td>
            <td>{state(p)}</td>
            <td>{p.lang === "en" ? (p.translation ? `#${p.translation.id} ${state(p.translation)}` : "none") : ""}</td>
          </tr>))}</tbody>
      </table>
      {!posts.length && <p className="text-gray-500">No posts yet.</p>}
    </div>
  );
}
