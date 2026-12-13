import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import BusinessCard, { cardInclude } from "@/components/BusinessCard";
import JsonLd, { breadcrumbs } from "@/components/JsonLd";
import PageHead from "@/components/PageHead";
import Ridges from "@/components/Ridges";
import { blocks, counterpart, PAGE_KIND, visible } from "@/lib/blog";
import { db } from "@/lib/db";
import { photoUrl } from "@/lib/photos";
import { score } from "@/lib/enquiry";
import { nm } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
export const dynamic = "force-dynamic";

const load = cache((slug: string) => db.post.findFirst({ where: { slug, ...visible() }, include: { destination: true } }));
type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P) {
  const p = await load((await params).slug);
  if (!p) return {};
  const other = await counterpart(p);
  // SEO-13: each language is its own URL, so the pair can point at each other
  const languages = other ? { [p.lang]: `/blog/${p.slug}`, [other.lang]: `/blog/${other.slug}` } : undefined;
  return { title: p.seoTitle || p.title, description: p.excerpt || undefined, alternates: { canonical: `/blog/${p.slug}`, ...(languages && { languages }) }, openGraph: { locale: p.lang === "hi" ? "hi_IN" : "en_IN", type: "article" } };
}

export default async function Post({ params }: P) {
  const p = await load((await params).slug);
  if (!p) notFound();
  const [other, lang] = [await counterpart(p), await getLang()], hi = p.lang === "hi";
  // CMS-04 (simple form): the best listings at the related destination, refreshed on every view
  const picked = p.related ? await db.business.findMany({ where: { status: "approved", slug: { in: p.related.split(",") } }, include: cardInclude }) : [];
  const related = picked.length ? picked : p.destinationId ? (await db.business.findMany({ where: { status: "approved", destinationId: p.destinationId }, include: cardInclude })).sort((a, b) => score(b) - score(a)).slice(0, 3) : [];
  const crumbs: [string, string][] = [[hi ? "होम" : "Home", "/"], ...(p.kind === PAGE_KIND ? [] : [[hi ? "यात्रा गाइड" : "Travel guides", "/blog"] as [string, string]]), [p.title, `/blog/${p.slug}`]];
  return (
    <main className="shell max-w-3xl" lang={p.lang}>
      <JsonLd data={{ "@type": "Article", headline: p.title, description: p.excerpt, inLanguage: p.lang, datePublished: p.publishedAt, dateModified: p.updatedAt }} />
      <JsonLd data={breadcrumbs(crumbs)} />
      <PageHead crumbs={crumbs} eyebrow={p.destination ? nm(p.lang as "en" | "hi", p.destination) : undefined} title={p.title}>
        {other && <Link href={`/blog/${other.slug}`} lang={other.lang} className="chip">{other.lang === "hi" ? "हिन्दी में पढ़ें" : "Read in English"}</Link>}
      </PageHead>
      {p.image ? <img src={photoUrl(p.image)} alt="" className="mb-8 aspect-[21/9] w-full rounded-3xl object-cover" /> : p.kind !== PAGE_KIND && <Ridges seed={p.slug} className="mb-8 aspect-[21/9] w-full rounded-3xl" />}
      <article className="space-y-5 pb-10 text-base leading-relaxed text-gray-700 md:text-lg">
        {blocks(p.body).map((b, i) => b.h ? <h2 key={i} className="pt-4 text-2xl font-extrabold tracking-[-0.03em] text-pine-800">{b.text}</h2> : <p key={i} className="whitespace-pre-line">{b.text}</p>)}
      </article>
      {p.tags && <ul aria-label={hi ? "टैग" : "Tags"} className="flex flex-wrap gap-2 pb-8">{p.tags.split(",").map((t) => <li key={t} className="chip">{t}</li>)}</ul>}
      {!!related.length && (picked.length > 0 || p.destination) && (
        <section lang={lang} className="space-y-4 pb-16">
          <h2 className="text-2xl font-extrabold tracking-[-0.03em] text-pine-800">{picked.length || !p.destination ? (hi ? "इस लेख से जुड़े व्यवसाय" : "Businesses in this guide") : hi ? `${nm("hi", p.destination)} के स्थानीय व्यवसाय` : `Local businesses in ${p.destination.name}`}</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{related.map((b, i) => <BusinessCard key={b.id} b={b} i={i} />)}</div>
        </section>
      )}
    </main>
  );
}
