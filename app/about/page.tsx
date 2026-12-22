import Link from "@/components/L";
import { ArrowUpRight, Compass, Handshake, Leaf, Lightbulb, MagnifyingGlass, Mountains } from "@phosphor-icons/react/dist/ssr";
import { iconFor } from "@/components/categoryIcon";
import Ridges from "@/components/Ridges";
import { db } from "@/lib/db";
import { nm } from "@/lib/i18n";
import { alternates } from "@/lib/langurl";
import { getLang } from "@/lib/lang";
import { faqList, lineList, pairList, publicPage, txt } from "@/lib/pages";

export async function generateMetadata() {
  const lang = await getLang(), page = await publicPage("about", lang);
  return { title: page.seoTitle || "About YatraKhoj", description: page.metaDescription, alternates: alternates(lang, "/about") };
}
export const dynamic = "force-dynamic";

const h2 = "text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl";
const Head = ({ k, t, p }: { k: string; t: string; p?: string }) => <div className="max-w-2xl space-y-2">{k && <p className="eyebrow">{k}</p>}<h2 className={h2}>{t}</h2>{p && <p className="text-gray-600">{p}</p>}</div>;

const TRUST_ICONS = [Compass, Handshake, MagnifyingGlass, Mountains] as const;
const VALUE_ICONS = [Handshake, MagnifyingGlass, Leaf, Lightbulb] as const;

export default async function About() {
  const lang = await getLang();
  const [page, cats] = await Promise.all([
    publicPage("about", lang),
    db.category.findMany({ where: { active: true }, orderBy: { name: "asc" }, include: { _count: { select: { businesses: { where: { status: "approved" } } } } } }),
  ]);
  const c = page.content, trust = pairList(c, "trustItems"), values = pairList(c, "valuesItems"), steps = pairList(c, "stepsItems"), faqs = faqList(c, "faqs");
  const story = txt(c, "storyBody").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const primaryLabel = txt(c, "primaryLabel"), primaryHref = txt(c, "primaryHref");
  const secondaryLabel = txt(c, "secondaryLabel"), secondaryHref = txt(c, "secondaryHref");
  const ctaButton = txt(c, "ctaButton"), ctaHref = txt(c, "ctaHref");

  return (
    <main className="space-y-20 pb-6">
      <section className="shell grid items-center gap-10 pt-10 md:grid-cols-[1.1fr_1fr] md:pt-14">
        <div className="space-y-5">
          {txt(c, "heroEyebrow") && <p className="eyebrow">{txt(c, "heroEyebrow")}</p>}
          <h1 className="text-4xl leading-[1.08] font-extrabold tracking-[-0.04em] text-pine-800 md:text-5xl">{txt(c, "heroTitle")} <span className="text-orange-600">{txt(c, "heroAccent")}</span></h1>
          {txt(c, "heroLede") && <p className="max-w-[52ch] text-gray-600">{txt(c, "heroLede")}</p>}
          <div className="flex flex-wrap gap-3">
            {primaryLabel && primaryHref && <Link href={primaryHref} className="btn-primary">{primaryLabel} <ArrowUpRight size={16} /></Link>}
            {secondaryLabel && secondaryHref && <Link href={secondaryHref} className="btn-ghost">{secondaryLabel}</Link>}
          </div>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-gray-700">{lineList(c, "heroChecks").map((t) => <li key={t}><span className="mr-1.5 text-green-600">✓</span>{t}</li>)}</ul>
        </div>
        <div className="relative aspect-[5/4] overflow-hidden rounded-3xl"><Ridges seed="about-hero" className="size-full" />
          {(txt(c, "heroCardTitle") || txt(c, "heroCardSub")) && <div className="absolute inset-x-5 bottom-5 rounded-2xl bg-white/95 p-4 shadow-lg">{txt(c, "heroCardTitle") && <p className="font-bold text-pine-800">{txt(c, "heroCardTitle")}</p>}{txt(c, "heroCardSub") && <p className="text-xs text-gray-500">{txt(c, "heroCardSub")}</p>}</div>}</div>
      </section>

      {!!trust.length && (
        <section className="shell grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {trust.map((item, i) => {
            const Icon = TRUST_ICONS[i % TRUST_ICONS.length];
            return <div key={i} className="flex items-center gap-3 rounded-[1.125rem] border border-gray-200 p-4"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-green-50 text-green-600"><Icon size={22} /></span><div><p className="text-sm font-bold text-pine-800">{item.a}</p><p className="text-xs text-gray-500">{item.b}</p></div></div>;
          })}
        </section>
      )}

      <section id="story" className="shell grid items-center gap-10 md:grid-cols-2">
        <div className="relative aspect-[5/4] overflow-hidden rounded-3xl"><Ridges seed="about-story" className="size-full" />
          {(txt(c, "storyCaptionTitle") || txt(c, "storyCaptionText")) && <p className="absolute bottom-4 left-4 rounded-xl bg-white/95 px-4 py-2 text-sm text-gray-600">{txt(c, "storyCaptionTitle") && <b className="text-pine-800">{txt(c, "storyCaptionTitle")}</b>}{txt(c, "storyCaptionTitle") && txt(c, "storyCaptionText") && " "}{txt(c, "storyCaptionText")}</p>}</div>
        <div className="space-y-4 text-gray-600">
          {txt(c, "storyEyebrow") && <p className="eyebrow">{txt(c, "storyEyebrow")}</p>}
          <h2 className={h2}>{txt(c, "storyHeading")}</h2>
          {story.map((p, i) => <p key={i}>{p}</p>)}
          {(txt(c, "storyQuote") || txt(c, "storyQuoteSub")) && <blockquote className="rounded-2xl border border-gray-200 bg-snow p-5 text-sm">{txt(c, "storyQuote") && <span className="font-bold text-pine-800">{txt(c, "storyQuote")}</span>}{txt(c, "storyQuote") && txt(c, "storyQuoteSub") && " "}{txt(c, "storyQuoteSub")}</blockquote>}
        </div>
      </section>

      <section className="shell space-y-8">
        <Head k={txt(c, "purposeEyebrow")} t={txt(c, "purposeHeading")} p={txt(c, "purposeIntro")} />
        <div className="grid gap-4 md:grid-cols-2">
          <article className="rounded-3xl bg-pine-800 p-8 text-white"><Compass size={28} className="text-orange-300" /><h3 className="mt-4 text-xl font-bold">{txt(c, "missionTitle")}</h3><p className="mt-2 text-pine-100">{txt(c, "missionText")}</p></article>
          <article className="rounded-3xl bg-snow p-8"><Mountains size={28} className="text-green-600" /><h3 className="mt-4 text-xl font-bold text-pine-800">{txt(c, "visionTitle")}</h3><p className="mt-2 text-gray-600">{txt(c, "visionText")}</p></article>
        </div>
      </section>

      {!!values.length && (
        <section className="shell space-y-8">
          <Head k={txt(c, "valuesEyebrow")} t={txt(c, "valuesHeading")} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {values.map((item, i) => {
              const Icon = VALUE_ICONS[i % VALUE_ICONS.length];
              return <article key={i} className="panel p-6"><Icon size={26} className="text-orange-600" /><h3 className="mt-3 font-bold text-pine-800">{item.a}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{item.b}</p></article>;
            })}
          </div>
        </section>
      )}

      <section id="services" className="shell scroll-mt-32 space-y-8">
        <Head k={txt(c, "servicesEyebrow")} t={txt(c, "servicesHeading")} p={txt(c, "servicesIntro")} />
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-7">
          {cats.map((cat, i) => {
            const I = iconFor(cat.name);
            return (
              <Link key={cat.id} href={`/search?q=${encodeURIComponent(cat.name)}`} className="lift rounded-[1.125rem] border border-gray-200 bg-white px-3 py-5 text-center">
                <span className={`mx-auto mb-3 grid size-[52px] place-items-center rounded-2xl ${i % 2 ? "bg-orange-100 text-orange-600" : "bg-green-50 text-green-600"}`}><I size={26} /></span>
                <h3 className="text-sm font-bold text-pine-800">{nm(lang, cat)}</h3>
                <p className="mt-1 text-[11px] text-gray-500">{cat._count.businesses} listing{cat._count.businesses === 1 ? "" : "s"}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {!!steps.length && (
        <section className="shell scroll-mt-32 space-y-8">
          <Head k={txt(c, "stepsEyebrow")} t={txt(c, "stepsHeading")} p={txt(c, "stepsIntro")} />
          <ol className="grid gap-4 md:grid-cols-3">{steps.map((item, i) => <li key={i} className="rounded-[1.125rem] border border-gray-200 p-6"><span className="grid size-9 place-items-center rounded-full bg-orange-100 font-mono font-bold text-orange-700">{i + 1}</span><h3 className="mt-3 font-bold text-pine-800">{item.a}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{item.b}</p></li>)}</ol>
        </section>
      )}

      {(txt(c, "ctaHeading") || txt(c, "ctaText") || (ctaButton && ctaHref)) && (
        <section className="shell"><div className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-pine-800 p-8 text-white md:p-10">
          <div className="max-w-xl space-y-2"><h2 className="text-2xl font-extrabold tracking-tight md:text-3xl">{txt(c, "ctaHeading")}</h2><p className="text-pine-100">{txt(c, "ctaText")}</p></div>
          {ctaButton && ctaHref && <Link href={ctaHref} className="btn-primary h-12 px-6">{ctaButton} <ArrowUpRight size={16} /></Link>}</div></section>
      )}

      {!!faqs.length && (
        <section className="shell space-y-8">
          <Head k={txt(c, "faqEyebrow")} t={txt(c, "faqHeading")} />
          <div className="grid gap-4 md:grid-cols-2">{faqs.map((f, i) => <article key={i} className="panel p-6"><h3 className="font-bold text-pine-800">{f.q}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{f.a}</p></article>)}</div>
        </section>
      )}
    </main>
  );
}
