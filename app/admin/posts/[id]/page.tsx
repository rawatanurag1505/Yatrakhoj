import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { KINDS, parseFaqs, SCHEMA_TYPES, standInSlug, STATUSES, UNTITLED, type PostStatus } from "@/lib/blog";
import { photoUrl } from "@/lib/photos";
import { db } from "@/lib/db";
import { istDay } from "@/lib/ist";
import FaqEditor from "@/components/FaqEditor";
import PostAutosave from "@/components/PostAutosave";
import RichEditor from "@/components/RichEditor";
import SeoPanel from "@/components/SeoPanel";
import Act from "../../Act";
import { hindi, remove, restore, save } from "../actions";
export const dynamic = "force-dynamic";

const ist = (d: Date | null) => (d ? istDay(d) : "");

export default async function Editor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string; restored?: string }> }) {
  await requireAdmin("posts");
  const [{ id }, sp, dests, authors] = await Promise.all([params, searchParams, db.destination.findMany({ orderBy: { name: "asc" } }), db.author.findMany({ orderBy: { name: "asc" } })]);
  const p = id === "new" ? null : await db.post.findUnique({ where: { id: Number(id) || 0 }, include: { translation: true, translationOf: true, revisions: { orderBy: { at: "desc" }, take: 20 } } });
  if (id !== "new" && !p) notFound();
  const kinds = [...new Set([...(await db.post.findMany({ distinct: ["kind"], select: { kind: true } })).map((x) => x.kind), ...KINDS])].sort();
  const hi = p?.lang === "hi";
  // what an autosaved draft was given in place of an empty box is shown as empty again
  const title = p?.title === UNTITLED ? "" : p?.title, slug = p && !standInSlug(p.slug) ? p.slug : "";
  const autosaves = !p || p.status === "draft";
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-pine-800 text-2xl font-extrabold tracking-[-0.03em]">{p ? (hi ? "Edit Hindi post" : "Edit post") : "New post"}</h1>
        {p && p.status === "published" && <Link href={`/blog/${p.slug}`} className="text-sm underline">View live</Link>}
      </div>
      {sp.err && <p role="alert" className="notice border-red-200 bg-red-50 text-red-800">{sp.err}</p>}
      {p?.translationOf && <p className="text-sm text-gray-600">Hindi version of <Link className="underline" href={`/admin/posts/${p.translationOf.id}`}>{p.translationOf.title}</Link>.</p>}
      <form key={sp.restored ?? "edit"} action={save} data-no-enter data-version={p?.updatedAt.toISOString() ?? ""} className="panel grid gap-4 p-6">
        {!autosaves && <input type="hidden" name="id" value={p.id} />}
        <div className="field"><label className="label" htmlFor="t">Title</label><input id="t" name="title" required maxLength={120} defaultValue={title} lang={hi ? "hi" : "en"} className="input" /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field"><label className="label" htmlFor="s">Slug</label><input id="s" name="slug" defaultValue={slug} placeholder="how-to-reach-tungnath (letters, digits, dashes)" className="input font-mono" /></div>
          <div className="field"><label className="label" htmlFor="d">Related destination</label>
            <select id="d" name="destinationId" defaultValue={p?.destinationId ?? ""} className="input"><option value="">None</option>{dests.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
        </div>
        <div className="field"><label className="label" htmlFor="k">Content type</label>
          <input id="k" name="kind" list="kinds" maxLength={40} required defaultValue={p?.kind ?? "Travel guide"} autoComplete="off" className="input" />
          <datalist id="kinds">{kinds.map((k) => <option key={k} value={k} />)}</datalist>
          <p className="hint">Type any name, or pick one already in use: a new name becomes a new type. A static page stays out of the article list and gets a footer link.</p></div>
        <div className="field"><label className="label" htmlFor="au">Author</label>
          <select id="au" name="bylineId" defaultValue={p?.bylineId ?? ""} className="input"><option value="">No author (shown as the YatraKhoj team)</option>{authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          <p className="hint">Shown in the article header, in an &ldquo;About the author&rdquo; box and in the search engine markup. <Link href="/admin/authors" className="font-semibold underline">Add or edit authors</Link>. {autosaves ? "A draft saves itself, so you can leave this page first." : "What you have typed here is kept on this device."}</p></div>
        <div className="field"><label className="label" htmlFor="e">Summary: shown on the blog list, and as the search result text (up to 500 characters)</label><textarea id="e" name="excerpt" rows={4} maxLength={500} defaultValue={p?.excerpt} lang={hi ? "hi" : "en"} className="input resize-y" /></div>
        <div className="field"><span className="label">Article text</span><RichEditor initial={p?.body ?? ""} lang={hi ? "hi" : "en"} />
          <p className="hint">Type or paste the article, then format it with the buttons. Pasting from Word or Google Docs keeps headings, bold, links, lists and tables.</p></div>
        <fieldset className="field"><legend className="label">Frequently asked questions</legend>
          <FaqEditor initial={parseFaqs(p?.faqs ?? "")} />
          <p className="hint">Shown at the end of the article as collapsible questions, and sent to search engines as FAQ markup.</p></fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field"><label className="label" htmlFor="st">When you press Save</label>
            <select id="st" name="status" defaultValue="published" className="input">{Object.entries(STATUSES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <p className="hint">Now: {STATUSES[(p?.status ?? "draft") as PostStatus]}. Pick Draft to keep it off the website.</p></div>
          <div className="field"><label className="label" htmlFor="pa">Publish date (IST; a future date schedules it)</label><input id="pa" type="date" name="publishedAt" defaultValue={ist(p?.publishedAt ?? null) || istDay(Date.now())} className="input" /></div>
        </div>
        <div className="field"><label className="label" htmlFor="img">Featured picture, shown on the blog list (JPG, PNG or WebP, at least 800 px wide)</label>
          {p?.image && <img src={photoUrl(p.image, true)} alt="Current featured picture" className="h-24 w-32 rounded object-cover" />}
          <input id="img" type="file" name="image" accept="image/jpeg,image/png,image/webp" className="w-full" />
          <label className="label mt-2" htmlFor="alt">Picture description (alt text)</label><input id="alt" name="imageAlt" maxLength={125} defaultValue={p?.imageAlt ?? ""} placeholder="Badrinath temple with snow-capped peaks behind it" className="input" />
          <p className="hint">Read by screen readers and used by image search. Leave the title words out and describe what the picture shows.</p></div>
        <div className="field"><label className="label" htmlFor="tg">Tags, separated by commas</label><input id="tg" name="tags" maxLength={300} defaultValue={p?.tags} className="input" /></div>
        <div className="field"><label className="label" htmlFor="rb">Related listings: page names, separated by commas</label><input id="rb" name="related" maxLength={600} defaultValue={p?.related} placeholder="himalayan-view-homestay-chopta" className="input" /></div>
        <details open className="space-y-4 rounded-2xl border border-gray-200 p-5">
          <summary className="cursor-pointer text-lg font-bold text-pine-800">Search engine settings (SEO)</summary>
          <div className="mt-4 grid gap-4">
            <SeoPanel host={(process.env.SITE_URL ?? "yatrakhoj.com").replace(/^https?:\/\//, "")} initialBody={p?.body ?? ""} initialFaqs={parseFaqs(p?.faqs ?? "").length} hasImage={!!p?.image} />
            <div className="field"><label className="label" htmlFor="sx">Search title (SEO title)</label><input id="sx" name="seoTitle" maxLength={70} defaultValue={p?.seoTitle ?? ""} placeholder="Empty: the article title is used" className="input" /><p className="hint">The blue link in Google, and the browser tab. 30 to 60 characters works best.</p></div>
            <div className="field"><label className="label" htmlFor="md">Meta description</label><textarea id="md" name="metaDescription" rows={3} maxLength={300} defaultValue={p?.metaDescription ?? ""} placeholder="Empty: the summary above is used" className="input" /><p className="hint">The text under the link in Google. 70 to 160 characters.</p></div>
            <div className="field"><label className="label" htmlFor="kw">Keywords, separated by commas</label><input id="kw" name="keywords" maxLength={300} defaultValue={p?.keywords ?? ""} placeholder="char dham yatra days, char dham by road" className="input" /><p className="hint">The first one is the main keyword the checklist looks for.</p></div>
            <div className="field"><label className="label" htmlFor="h1">Page heading (H1)</label><input id="h1" name="h1" maxLength={120} defaultValue={p?.h1 ?? ""} placeholder="Empty: the article title is used" className="input" /><p className="hint">The one big heading on the page. Headings inside the text start at H2 (Heading) and H3 (Subheading), so the page never has two H1s.</p></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="field"><label className="label" htmlFor="sty">Schema type</label>
                <select id="sty" name="schemaType" defaultValue={p?.schemaType ?? "Article"} className="input">{SCHEMA_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
                <p className="hint">Article data (headline, dates, picture, author) is added automatically. FAQ and breadcrumb markup too.</p></div>
            </div>
            <div className="field"><label className="label" htmlFor="sx2">Extra schema (JSON-LD, optional)</label><textarea id="sx2" name="schemaExtra" rows={6} maxLength={20000} defaultValue={p?.schemaExtra ?? ""} placeholder={'{"@type": "HowTo", "name": "…"}'} className="input font-mono text-sm" spellCheck={false} /><p className="hint">For advanced use: one JSON object with an @type, or a list of them. It is checked when you save.</p></div>
          </div>
        </details>
        <div className="flex flex-wrap items-center gap-4">
          <button className="btn-primary h-10 w-fit">Save</button>
          {autosaves ? <PostAutosave id={p?.id ?? null} /> : <p className="text-sm text-gray-600">Nothing changes until you press Save. What you type is kept on this device meanwhile.</p>}
        </div>
      </form>

      {p && p.lang === "en" && (p.translation
        ? <p className="text-sm">Hindi version: <Link className="underline" href={`/admin/posts/${p.translation.id}`}>{p.translation.title}</Link></p>
        : <div className="space-y-1"><Act action={hindi} fields={{ id: p.id }} tone="go">Start Hindi version</Act><p className="hint">Creates a linked Hindi draft with this text for you to translate. It stays hidden until you press Save on it, which publishes it: translate first.</p></div>)}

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
