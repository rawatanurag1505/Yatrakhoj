import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { KINDS, STATUSES } from "@/lib/blog";
import { photoUrl } from "@/lib/photos";
import { db } from "@/lib/db";
import { istDay } from "@/lib/ist";
import Act from "../../Act";
import { hindi, remove, restore, save } from "../actions";
export const dynamic = "force-dynamic";

const ist = (d: Date | null) => (d ? istDay(d) : "");

export default async function Editor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  await requireAdmin("posts");
  const [{ id }, sp, dests] = await Promise.all([params, searchParams, db.destination.findMany({ orderBy: { name: "asc" } })]);
  const p = id === "new" ? null : await db.post.findUnique({ where: { id: Number(id) || 0 }, include: { translation: true, translationOf: true, revisions: { orderBy: { at: "desc" }, take: 20 } } });
  if (id !== "new" && !p) notFound();
  const hi = p?.lang === "hi";
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-pine-800 text-2xl font-extrabold tracking-[-0.03em]">{p ? (hi ? "Edit Hindi post" : "Edit post") : "New post"}</h1>
        {p && p.status === "published" && <Link href={`/blog/${p.slug}`} className="text-sm underline">View live</Link>}
      </div>
      {sp.err && <p role="alert" className="notice border-red-200 bg-red-50 text-red-800">{sp.err}</p>}
      {p?.translationOf && <p className="text-sm text-gray-600">Hindi version of <Link className="underline" href={`/admin/posts/${p.translationOf.id}`}>{p.translationOf.title}</Link>.</p>}
      <form action={save} className="panel grid gap-4 p-6">
        {p && <input type="hidden" name="id" value={p.id} />}
        <div className="field"><label className="label" htmlFor="t">Title</label><input id="t" name="title" required maxLength={120} defaultValue={p?.title} lang={hi ? "hi" : "en"} className="input" /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field"><label className="label" htmlFor="s">Slug</label><input id="s" name="slug" defaultValue={p?.slug} placeholder="how-to-reach-tungnath (letters, digits, dashes)" className="input font-mono" /></div>
          <div className="field"><label className="label" htmlFor="d">Related destination</label>
            <select id="d" name="destinationId" defaultValue={p?.destinationId ?? ""} className="input"><option value="">None</option>{dests.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
        </div>
        <div className="field"><label className="label" htmlFor="k">Content type</label>
          <select id="k" name="kind" defaultValue={p?.kind ?? "Travel guide"} className="input">{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
          <p className="hint">A static page stays out of the article list and gets a footer link. FAQs can be a static page with each question as a ## heading.</p></div>
        <div className="field"><label className="label" htmlFor="e">Summary: shown under the title, and as the search result text (up to 500 characters)</label><textarea id="e" name="excerpt" rows={4} maxLength={500} defaultValue={p?.excerpt} lang={hi ? "hi" : "en"} className="input resize-y" /></div>
        <div className="field"><label className="label" htmlFor="b">Article text</label><textarea id="b" name="body" required rows={30} defaultValue={p?.body} lang={hi ? "hi" : "en"} className="input min-h-[28rem] resize-y font-mono text-sm leading-relaxed" placeholder="Paste or type the whole article here." />
          <details className="hint"><summary className="cursor-pointer font-semibold">Formatting guide</summary>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-gray-50 p-3 text-xs leading-relaxed whitespace-pre-wrap">{`Leave a blank line between paragraphs and blocks.

## A section heading
**bold text** and [a link](/chopta) or [outside](https://example.com)

- a bullet
- another bullet

1. a numbered step
2. the next step

| Route | Days | From |
| Road from Haridwar | 10 | Rs 22,000 |
| Helicopter | 6 | On request |

> A highlighted note

### A question for the FAQ?
The answer goes in the paragraph(s) below it.`}</pre></details></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field"><label className="label" htmlFor="st">Status</label>
            <select id="st" name="status" defaultValue={p?.status ?? "draft"} className="input">{Object.entries(STATUSES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="field"><label className="label" htmlFor="pa">Publish date (IST; a future date schedules it)</label><input id="pa" type="date" name="publishedAt" defaultValue={ist(p?.publishedAt ?? null)} className="input" /></div>
        </div>
        <div className="field"><label className="label" htmlFor="img">Featured picture (JPG, PNG or WebP, at least 800 px wide)</label>
          {p?.image && <img src={photoUrl(p.image, true)} alt="Current featured picture" className="h-24 w-32 rounded object-cover" />}
          <input id="img" type="file" name="image" accept="image/jpeg,image/png,image/webp" /></div>
        <div className="field"><label className="label" htmlFor="tg">Tags, separated by commas</label><input id="tg" name="tags" maxLength={300} defaultValue={p?.tags} className="input" /></div>
        <div className="field"><label className="label" htmlFor="rb">Related listings: page names, separated by commas</label><input id="rb" name="related" maxLength={600} defaultValue={p?.related} placeholder="himalayan-view-homestay-chopta" className="input" /></div>
        <div className="field"><label className="label" htmlFor="sx">Search engine title (optional)</label><input id="sx" name="seoTitle" maxLength={70} defaultValue={p?.seoTitle ?? ""} className="input" /></div>
        <button className="btn-primary h-10 w-fit">Save</button>
      </form>

      {p && p.lang === "en" && (p.translation
        ? <p className="text-sm">Hindi version: <Link className="underline" href={`/admin/posts/${p.translation.id}`}>{p.translation.title}</Link></p>
        : <div className="space-y-1"><Act action={hindi} fields={{ id: p.id }} tone="go">Start Hindi version</Act><p className="hint">Creates a linked Hindi draft with this text for you to translate. It stays hidden until you publish it.</p></div>)}

      {!!p?.revisions.length && (
        <section className="space-y-3">
          <h2 className="font-semibold">History</h2>
          <ul className="divide-y divide-gray-200 text-sm">{p.revisions.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2"><span><span className="font-mono text-xs text-gray-500">{r.at.toISOString().slice(0, 16).replace("T", " ")} UTC</span> · {r.title}</span><Act action={restore} fields={{ revisionId: r.id }}>Restore</Act></li>
          ))}</ul>
        </section>
      )}
      {p && !p.translation && <Act action={remove} fields={{ id: p.id }} ask="Why delete? (cannot be undone)" tone="danger">Delete post</Act>}
    </div>
  );
}
