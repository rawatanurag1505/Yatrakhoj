import { ArrowsClockwise, BookmarkSimple, CalendarBlank, CaretRight, Clock, FacebookLogo, Globe, InstagramLogo, LinkedinLogo, User, XLogo, YoutubeLogo } from "@phosphor-icons/react/dist/ssr";
import { notFound } from "next/navigation";
import { cache } from "react";
import BusinessCard, { cardInclude } from "@/components/BusinessCard";
import Comments from "@/components/Comments";
import Faqs from "@/components/Faq";
import JsonLd, { breadcrumbs } from "@/components/JsonLd";
import Link from "@/components/L";
import Prose from "@/components/Prose";
import Ridges from "@/components/Ridges";
import { NETWORKS, parseLinks } from "@/lib/authors";
import { counterpart, indexFor, PAGE_KIND, parseBody, parseFaqs, plain, readMinutes, schemaExtraBlocks, visible } from "@/lib/blog";
import { db } from "@/lib/db";
import { photoUrl } from "@/lib/photos";
import { rankInclude, rankList } from "@/lib/ranking";
import { nm } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
export const dynamic = "force-dynamic";

const load = cache((slug: string) => db.post.findFirst({ where: { slug, ...visible() }, include: { destination: true, byline: true } }));
type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P) {
  const p = await load((await params).slug);
  if (!p) return {};
  const other = await counterpart(p);
  // SEO-13: each language is its own URL, so the pair can point at each other
  const languages = other ? { [p.lang]: `/blog/${p.slug}`, [other.lang]: `/blog/${other.slug}` } : undefined;
  return {
    title: p.seoTitle || p.title, description: p.metaDescription || p.excerpt || undefined,
    ...(p.keywords && { keywords: p.keywords.split(",") }),
    alternates: { canonical: `/blog/${p.slug}`, ...(languages && { languages }) },
    openGraph: { locale: p.lang === "hi" ? "hi_IN" : "en_IN", type: "article", ...(p.image && { images: [{ url: photoUrl(p.image), alt: p.imageAlt || p.title }] }) },
  };
}

const ICONS = { instagram: InstagramLogo, facebook: FacebookLogo, x: XLogo, youtube: YoutubeLogo, linkedin: LinkedinLogo, website: Globe };
const day = (d: Date, hi: boolean) => d.toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

export default async function Post({ params, searchParams }: P & { searchParams: Promise<{ sent?: string }> }) {
  const p = await load((await params).slug);
  if (!p) notFound();
  const [other, lang] = [await counterpart(p), await getLang()], hi = p.lang === "hi", page = p.kind === PAGE_KIND;
  const nodes = parseBody(p.body), faq = parseFaqs(p.faqs);
  // CMS-04 (simple form): the best listings at the related destination, refreshed on every view
  const picked = p.related ? await db.business.findMany({ where: { status: "approved", slug: { in: p.related.split(",") } }, include: cardInclude }) : [];
  const related = picked.length ? picked : p.destinationId ? (await rankList(await db.business.findMany({ where: { status: "approved", destinationId: p.destinationId }, include: rankInclude }), { destination: { id: p.destinationId } }, { applyNewListingBoost: true })).slice(0, 3) : [];
  // more reading: same destination first, then same type
  const more = page ? [] : (await indexFor(p.lang as "en" | "hi")).filter((x) => x.id !== p.id).sort((x, y) => Number(y.destinationId === p.destinationId && !!p.destinationId) - Number(x.destinationId === p.destinationId && !!p.destinationId) || Number(y.kind === p.kind) - Number(x.kind === p.kind)).slice(0, 3);
  const crumbs: [string, string][] = [[hi ? "होम" : "Home", "/"], ...(page ? [] : [[hi ? "ब्लॉग" : "Blog", "/blog"] as [string, string]]), [p.title, `/blog/${p.slug}`]];
  const minutes = readMinutes(p.body), updated = p.publishedAt && p.updatedAt.getTime() - p.publishedAt.getTime() > 864e5 ? p.updatedAt : null;
  const by = p.byline, byLinks = parseLinks(by?.links ?? ""), site = process.env.SITE_URL ?? "http://localhost:3000";
  const person = by && { "@type": "Person", name: by.name, ...(by.bio && { description: by.bio }), ...(by.photo && { image: new URL(photoUrl(by.photo), site).href }), ...(Object.keys(byLinks).length && { sameAs: Object.values(byLinks) }) };
  const chip = "inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm text-white/90";
  return (
    <main className="shell max-w-5xl pt-6 pb-4 md:pt-10" lang={p.lang}>
      <JsonLd data={{ "@type": p.schemaType, headline: p.h1 || p.title, description: p.metaDescription || p.excerpt, ...(p.keywords && { keywords: p.keywords }), inLanguage: p.lang, datePublished: p.publishedAt, dateModified: p.updatedAt, ...(p.image && { image: photoUrl(p.image) }), author: person ?? { "@type": "Organization", name: "YatraKhoj" } }} />
      <JsonLd data={breadcrumbs(crumbs)} />
      {schemaExtraBlocks(p.schemaExtra).map((x, i) => <JsonLd key={i} data={x} />)}
      {!!faq.length && <JsonLd data={{ "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: plain(f.a) } })) }} />}
      <header className="relative isolate overflow-hidden rounded-[2rem] bg-gradient-to-br from-pine-800 via-pine-900 to-pine-950 px-6 py-10 text-white md:px-12 md:py-14">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-white/70">
          {crumbs.map(([label, href], i) => (
            <span key={href} className="flex items-center gap-1.5">
              {i > 0 && <CaretRight size={12} />}
              {i < crumbs.length - 1 ? <Link href={href} className="hover:text-white">{label}</Link> : <span className="line-clamp-1 max-w-[28ch] text-white/90">{label}</span>}
            </span>
          ))}
        </nav>
        {p.destination && <p className="mt-6 text-xs font-extrabold tracking-[0.13em] text-orange-300 uppercase">{nm(p.lang as "en" | "hi", p.destination)}</p>}
        <h1 className={`${p.destination ? "mt-2" : "mt-6"} max-w-[22ch] text-4xl leading-[1.08] font-extrabold tracking-[-0.04em] md:text-5xl`}>{p.h1 || p.title}</h1>
        {/* a post's summary and picture belong to the blog list; a static page has no card there, so it keeps both */}
        {page && p.excerpt && <p className="mt-5 max-w-[64ch] text-lg leading-relaxed text-white/80">{p.excerpt}</p>}
        {!page && (
          <ul className="mt-7 flex flex-wrap gap-3">
            <li className={chip}>{by?.photo ? <img src={photoUrl(by.photo, true)} alt="" className="size-6 rounded-full object-cover" /> : <User size={16} className="text-orange-300" />}{by ? by.name : hi ? "यात्राखोज टीम" : "YatraKhoj team"}</li>
            {p.publishedAt && <li className={chip}><CalendarBlank size={16} className="text-orange-300" />{day(p.publishedAt, hi)}</li>}
            {updated && <li className={chip}><ArrowsClockwise size={16} className="text-orange-300" />{hi ? "अपडेट" : "Updated"} {day(updated, hi)}</li>}
            <li className={chip}><BookmarkSimple size={16} className="text-orange-300" />{p.kind}</li>
            <li className={chip}><Clock size={16} className="text-orange-300" />{hi ? `${minutes} मिनट में पढ़ें` : `${minutes} min read`}</li>
          </ul>
        )}
        {other && <Link href={`/blog/${other.slug}`} lang={other.lang} className="mt-6 inline-flex rounded-full bg-white px-4 py-2 text-sm font-bold text-pine-800 hover:bg-orange-50">{other.lang === "hi" ? "हिन्दी में पढ़ें" : "Read in English"}</Link>}
      </header>
      {page && p.image && <img src={photoUrl(p.image)} alt={p.imageAlt} className="mt-6 aspect-[2/1] w-full rounded-[2rem] object-cover" />}
      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <article className="min-w-0 space-y-5 pb-6 text-base leading-relaxed text-gray-700 md:text-lg">
          <Prose nodes={nodes} />
          <Faqs items={faq} eyebrow={hi ? "सवाल-जवाब" : "FAQ"} title={hi ? "अक्सर पूछे जाने वाले सवाल" : "Frequently asked questions"} />
          {p.tags && <ul aria-label={hi ? "टैग" : "Tags"} className="flex flex-wrap gap-2 pt-4">{p.tags.split(",").map((t) => <li key={t} className="chip">{t}</li>)}</ul>}
          {by && !page && (
            <aside aria-label={hi ? "लेखक के बारे में" : "About the author"} className="mt-6 flex flex-col gap-5 rounded-[1.125rem] border border-gray-200 bg-snow p-6 sm:flex-row">
              {by.photo ? <img src={photoUrl(by.photo, true)} alt={by.name} loading="lazy" className="size-24 shrink-0 rounded-full object-cover" /> : <span aria-hidden className="grid size-24 shrink-0 place-items-center rounded-full bg-pine-100 text-3xl font-bold text-pine-800">{by.name[0]}</span>}
              <div className="min-w-0 space-y-2">
                <p className="eyebrow">{hi ? "लेखक के बारे में" : "About the author"}</p>
                <p className="text-xl font-extrabold tracking-[-0.02em] text-pine-800">{by.name}</p>
                {by.bio && <p className="text-base whitespace-pre-line text-gray-700">{by.bio}</p>}
                {!!Object.keys(byLinks).length && (
                  <ul className="flex flex-wrap gap-2 pt-1">
                    {NETWORKS.filter(([k]) => byLinks[k]).map(([k, label]) => { const I = ICONS[k]; return (
                      <li key={k}><a href={byLinks[k]} rel="noopener noreferrer me" target="_blank" aria-label={`${by.name} on ${label}`} title={label} className="grid size-10 place-items-center rounded-full border border-gray-300 bg-white text-pine-800 hover:border-orange-400 hover:text-orange-600"><I size={20} /></a></li>
                    ); })}
                  </ul>
                )}
              </div>
            </aside>
          )}
          {!page && <Comments postId={p.id} slug={p.slug} lang={hi ? "hi" : "en"} waiting={(await searchParams).sent === "waiting"} />}
        </article>
        {!page && (
          <aside className="space-y-4 self-start lg:sticky lg:top-24">
            <div className="panel space-y-4 p-5 text-sm">
              <p className="eyebrow">{hi ? "लेख एक नज़र में" : "Article quick facts"}</p>
              <dl className="space-y-3">
                <div><dt className="text-gray-500">{hi ? "श्रेणी" : "Category"}</dt><dd className="font-bold text-pine-800">{p.kind}</dd></div>
                {p.publishedAt && <div><dt className="text-gray-500">{hi ? "प्रकाशित" : "Published"}</dt><dd className="font-bold text-pine-800">{day(p.publishedAt, hi)}</dd></div>}
                <div><dt className="text-gray-500">{hi ? "पढ़ने का समय" : "Read time"}</dt><dd className="font-bold text-pine-800">{hi ? `${minutes} मिनट` : `${minutes} min`}</dd></div>
              </dl>
            </div>
            {p.destination && (
              <div className="rounded-[1.125rem] bg-pine-900 p-5 text-white">
                <p className="text-xs font-extrabold tracking-[0.13em] text-orange-300 uppercase">{hi ? "यात्रा की योजना?" : "Planning this trip?"}</p>
                <p className="mt-2 text-sm text-white/80">{hi ? `${nm("hi", p.destination)} के स्थानीय होमस्टे, टैक्सी और गाइड देखें।` : `Find local homestays, taxis and guides in ${p.destination.name}.`}</p>
                <Link href={`/${p.destination.slug}`} className="mt-4 inline-flex rounded-full bg-orange-500 px-4 py-2 text-sm font-bold text-white hover:bg-orange-600">{hi ? `${nm("hi", p.destination)} देखें` : `Explore ${p.destination.name}`}</Link>
              </div>
            )}
          </aside>
        )}
      </div>
      {!!related.length && (picked.length > 0 || p.destination) && (
        <section lang={lang} className="space-y-4 py-10">
          <h2 className="text-2xl font-extrabold tracking-[-0.03em] text-pine-800">{picked.length || !p.destination ? (hi ? "इस लेख से जुड़े व्यवसाय" : "Businesses in this guide") : hi ? `${nm("hi", p.destination)} के बेहतरीन स्थानीय व्यवसाय` : `Top local businesses in ${p.destination.name}`}</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{related.map((b, i) => <BusinessCard key={b.id} b={b} i={i} />)}</div>
        </section>
      )}
      {!!more.length && (
        <section className="space-y-4 pt-6 pb-16">
          <div className="space-y-1"><p className="eyebrow">{hi ? "और पढ़ें" : "Keep reading"}</p><h2 className="text-2xl font-extrabold tracking-[-0.03em] text-pine-800">{hi ? "संबंधित लेख" : "Related articles"}</h2></div>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {more.map((m) => (
              <li key={m.id}>
                <Link href={`/blog/${m.slug}`} className="lift group block h-full overflow-hidden rounded-[1.125rem] border border-gray-200 bg-white">
                  {m.image ? <img src={photoUrl(m.image, true)} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" /> : <Ridges seed={m.slug} className="aspect-[16/9] w-full" />}
                  <div className="space-y-2 p-5">
                    <p className="eyebrow">{m.kind}</p>
                    <h3 lang={m.lang} className="leading-snug font-bold text-pine-800">{m.title}</h3>
                    <p lang={m.lang} className="line-clamp-2 text-sm text-gray-600">{m.excerpt}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
