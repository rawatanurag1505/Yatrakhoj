import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import Section from "@/components/Section";
import StatusPill from "@/components/StatusPill";
import { requireAdmin } from "@/lib/admin";
import { PAGE_KIND } from "@/lib/blog";
import { db } from "@/lib/db";
import { PAGE_DEFS, PAGE_SLUGS, pageStatuses, type PageDef } from "@/lib/pages";
import Act from "../Act";
import { publish } from "./actions";
export const dynamic = "force-dynamic";
export const metadata = { title: "Pages" };

const GROUPS: PageDef["group"][] = ["Homepage", "Informational", "Legal"];
const LANGS = [["en", "English"], ["hi", "Hindi"]] as const;

export default async function Pages({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  await requireAdmin("pages");
  const [sp, statuses, posts] = await Promise.all([
    searchParams,
    pageStatuses(),
    db.post.findMany({ where: { kind: PAGE_KIND }, orderBy: { id: "desc" }, select: { id: true, title: true, slug: true, status: true, publishedAt: true } }),
  ]);
  const now = new Date();
  const statusOf = new Map(statuses.map((s) => [`${s.slug}:${s.lang}`, s]));
  const postState = (p: { status: string; publishedAt: Date | null }) => (p.status !== "published" ? "draft" : p.publishedAt && p.publishedAt > now ? "scheduled" : "published");

  return (
    <div className="space-y-8">
      <PageHeader title="Pages" sub="Homepage copy, informational pages and legal policies, in English and Hindi. Built-in copy stays live until you publish an override; unpublished overrides stay hidden." />
      {sp.msg && <p role="status" className="notice border-green-200 bg-green-50 text-green-800">{sp.msg}</p>}
      {sp.err && <p role="alert" className="notice border-red-200 bg-red-50 text-red-800">{sp.err}</p>}
      {GROUPS.map((group) => {
        const slugs = PAGE_SLUGS.filter((s) => PAGE_DEFS[s].group === group);
        return (
          <Section key={group} title={group} count={slugs.length}>
            {slugs.map((slug) => {
              const def = PAGE_DEFS[slug];
              return (
                <div key={slug} className="grid gap-3 py-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] md:gap-4">
                  <div className="min-w-0">
                    <Link href={`/admin/pages/${slug}`} className="font-semibold text-pine-900 underline-offset-2 hover:underline">{def.label}</Link>
                    <p className="mt-0.5 font-mono text-xs text-gray-500">{def.path}</p>
                    <p className="text-xs text-gray-500">{def.kind === "rich" ? "Rich text" : "Structured page"}</p>
                  </div>
                  {LANGS.map(([lang, label]) => {
                    const s = statusOf.get(`${slug}:${lang}`), exists = !!s?.exists, published = !!s?.published;
                    return (
                      <div key={lang} className="space-y-1.5">
                        <p className="text-xs font-semibold text-gray-500">{label}</p>
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusPill status={!exists ? "built-in" : published ? "published" : "draft"} />
                          <Link href={`/admin/pages/${slug}?lang=${lang}`} className="text-sm font-semibold text-pine-700 underline underline-offset-2">Edit</Link>
                          {exists && (
                            <Act action={publish} fields={{ slug, lang, published: published ? "0" : "1" }} tone={published ? "plain" : "go"}>
                              {published ? "Unpublish" : "Publish"}
                            </Act>
                          )}
                        </div>
                        {s?.updatedAt && <p className="font-mono text-[11px] text-gray-400">{s.updatedAt.toISOString().slice(0, 16).replace("T", " ")} UTC</p>}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </Section>
        );
      })}

      <Section title="Custom static pages" count={posts.length} sub="Static pages written in Posts appear in the footer at /blog/… and are edited in the post editor." empty="No static pages in Posts yet. Create one in Posts with the content type Static page.">
        {posts.map((p) => (
          <div key={p.id} className="grid items-center gap-x-4 gap-y-1 py-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
            <div className="min-w-0">
              <Link href={`/admin/posts/${p.id}`} className="font-semibold break-words text-pine-900 underline-offset-2 hover:underline">{p.title}</Link>
              <p className="font-mono text-xs text-gray-500">/blog/{p.slug}</p>
            </div>
            <div><StatusPill status={postState(p)} /></div>
            <Link href={`/blog/${p.slug}`} className="text-sm font-semibold text-pine-700 underline underline-offset-2">View</Link>
          </div>
        ))}
      </Section>
    </div>
  );
}
