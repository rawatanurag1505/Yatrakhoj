import Link from "next/link";
import { notFound } from "next/navigation";
import FaqEditor from "@/components/FaqEditor";
import PageHeader from "@/components/PageHeader";
import PairEditor from "@/components/PairEditor";
import RichEditor from "@/components/RichEditor";
import StatusPill from "@/components/StatusPill";
import { requireAdmin } from "@/lib/admin";
import type { Lang } from "@/lib/i18n";
import { localize } from "@/lib/langurl";
import type { RichText } from "@/lib/page-text";
import { defaults, faqList, isPageSlug, lineList, PAGE_DEFS, pairList, storedPage, txt, type PageContent } from "@/lib/pages";
import Act from "../../Act";
import { reset, save } from "../actions";
export const dynamic = "force-dynamic";
export const metadata = { title: "Edit page" };

const LANGS: [Lang, string][] = [["en", "English"], ["hi", "हिंदी"]];

export default async function Editor({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ lang?: string; msg?: string; err?: string }> }) {
  await requireAdmin("pages");
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  if (!isPageSlug(slug)) notFound();
  const lang: Lang = sp.lang === "hi" ? "hi" : "en";
  const def = PAGE_DEFS[slug], base = defaults(slug, lang), stored = await storedPage(slug, lang);
  const content = stored?.content ?? base.content;
  const pc = content as PageContent, rich = content as RichText;

  return (
    <div className="space-y-6">
      <PageHeader title={`${def.label} · ${lang === "hi" ? "Hindi" : "English"}`} sub={<>Live at <Link href={localize(lang, def.path)} className="font-mono text-pine-700 underline underline-offset-2">{def.path}</Link>. Built-in copy stays live until an override is published.</>}>
        <Link href="/admin/pages" className="btn h-10 border border-gray-300 bg-white px-4 text-gray-700">All pages</Link>
        <Link href={localize(lang, def.path)} className="btn h-10 border border-gray-300 bg-white px-4 text-gray-700">View live</Link>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        {LANGS.map(([code, label]) => (
          <Link key={code} href={`/admin/pages/${slug}?lang=${code}`} aria-current={code === lang ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${code === lang ? "bg-pine-800 text-white" : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}>{label}</Link>
        ))}
      </div>

      {sp.msg && <p role="status" className="notice border-green-200 bg-green-50 text-green-800">{sp.msg}</p>}
      {sp.err && <p role="alert" className="notice border-red-200 bg-red-50 text-red-800">{sp.err}</p>}

      <div className="flex flex-wrap items-center gap-3 text-sm text-gray-600">
        <StatusPill status={!stored ? "built-in" : stored.published ? "published" : "draft"} />
        <span>{!stored ? "Built-in copy is live. Saving creates an override for this language." : stored.published ? "Published: visitors see this copy." : "Draft override saved: visitors still see the built-in copy until you publish."}</span>
        {stored?.updatedAt && <span className="font-mono text-xs text-gray-400">Last saved {stored.updatedAt.toISOString().slice(0, 16).replace("T", " ")} UTC</span>}
      </div>

      {/* the key changes on reset, so the list editors take the built-in rows instead of keeping the old ones */}
      <form key={`${slug}:${lang}:${!!stored}`} action={save} className="space-y-6">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="lang" value={lang} />

        {def.kind === "rich" ? (
          <div className="panel space-y-4 p-6">
            <div className="field"><label className="label" htmlFor="title">Title *</label><input id="title" name="title" required maxLength={120} defaultValue={rich.title} lang={lang === "hi" ? "hi" : "en"} className="input" /></div>
            <div className="field"><label className="label" htmlFor="intro">Intro paragraph</label><textarea id="intro" name="intro" rows={3} maxLength={600} defaultValue={rich.intro} lang={lang === "hi" ? "hi" : "en"} className="input" /><p className="hint">Shown under the title in larger text. Leave empty to hide it.</p></div>
            <div className="field"><span className="label">Page text *</span>
              <RichEditor initial={rich.body} lang={lang === "hi" ? "hi" : "en"} name="body" />
              <p className="hint">Headings start at Heading 2 because the title is already the page H1. Links to /contact, /terms and other site pages work as written.</p></div>
          </div>
        ) : (def.sections ?? []).map((sec) => (
          <fieldset key={sec.title} className="panel space-y-4 p-6">
            <legend className="px-1 text-lg font-bold text-pine-800">{sec.title}</legend>
            {sec.fields.map((field) => (
              <div key={field.key} className="field">
                <label className="label" htmlFor={`f-${field.key}`}>{field.label}{field.required ? " *" : ""}</label>
                {field.type === "lines" ? (
                  <>
                    <textarea id={`f-${field.key}`} name={field.key} rows={Math.min(8, Math.max(3, lineList(pc, field.key).length + 1))} defaultValue={lineList(pc, field.key).join("\n")} lang={lang === "hi" ? "hi" : "en"} className="input" />
                    <p className="hint">One entry per line{field.maxItems ? `, up to ${field.maxItems}` : ""}. Leave empty to hide the list.</p>
                  </>
                ) : field.type === "items" ? (
                  <>
                    <PairEditor name={field.key} initial={pairList(pc, field.key)} labels={field.itemLabels ?? ["Title", "Text"]} maxA={field.max} maxB={field.maxB ?? field.max} maxItems={field.maxItems ?? 8} addLabel="Add row" />
                    <p className="hint">Up to {field.maxItems ?? 8} rows. Each row needs both fields; empty rows are ignored.</p>
                  </>
                ) : field.type === "faqs" ? (
                  <>
                    <FaqEditor initial={faqList(pc, field.key)} name={field.key} emptyHint="No questions yet. They appear on the page as cards." />
                    <p className="hint">Up to {field.maxItems ?? 12} questions. Empty questions are ignored.</p>
                  </>
                ) : field.type === "textarea" ? (
                  <textarea id={`f-${field.key}`} name={field.key} rows={field.key === "storyBody" ? 10 : 4} maxLength={field.max} required={field.required} defaultValue={txt(pc, field.key)} lang={lang === "hi" ? "hi" : "en"} className="input" />
                ) : (
                  <input id={`f-${field.key}`} name={field.key} type={field.type === "email" ? "email" : "text"} maxLength={field.max} required={field.required} defaultValue={txt(pc, field.key)} lang={lang === "hi" ? "hi" : "en"} placeholder={field.type === "link" ? "/search or https://…" : field.type === "email" ? "name@example.com" : undefined} className={`input${field.type === "link" ? " font-mono" : ""}`} />
                )}
                {field.hint && <p className="hint">{field.hint}</p>}
              </div>
            ))}
          </fieldset>
        ))}

        <fieldset className="panel space-y-4 p-6">
          <legend className="px-1 text-lg font-bold text-pine-800">Search engine settings</legend>
          <div className="field"><label className="label" htmlFor="seoTitle">Search title (SEO title)</label>
            <input id="seoTitle" name="seoTitle" maxLength={70} defaultValue={stored?.seoTitle ?? ""} placeholder={base.seoTitle || "YatraKhoj"} className="input" />
            <p className="hint">The blue link in Google and the browser tab. Leave empty to use the built-in title{base.seoTitle ? `: “${base.seoTitle}”` : ""}.</p></div>
          <div className="field"><label className="label" htmlFor="metaDescription">Meta description</label>
            <textarea id="metaDescription" name="metaDescription" rows={3} maxLength={300} defaultValue={stored?.metaDescription ?? ""} placeholder={base.metaDescription} className="input" />
            <p className="hint">The text under the link in Google. Leave empty to use the built-in description.</p></div>
        </fieldset>

        <div className="panel space-y-4 p-6">
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="published" value="1" defaultChecked={stored?.published ?? false} className="mt-0.5 size-4" />
            <span><b className="text-pine-900">Published</b><span className="block text-gray-600">Visitors see this copy. Unpublished overrides stay hidden and the built-in copy is shown instead.</span></span>
          </label>
          <button className="btn-primary h-10 w-fit">Save</button>
        </div>
      </form>

      {stored && (
        <div className="space-y-2">
          <Act action={reset} fields={{ slug, lang }} ask="Why reset this language to the built-in copy? (deletes the saved override)" tone="danger">Reset to built-in copy</Act>
          <p className="hint">Deletes the saved {lang === "hi" ? "Hindi" : "English"} override. Visitors see the built-in copy again.</p>
        </div>
      )}
    </div>
  );
}
