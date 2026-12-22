import Link from "@/components/L";
import { ArrowRight, ChatCircleText, Check, CheckCircle, Storefront } from "@phosphor-icons/react/dist/ssr";
import Ridges from "@/components/Ridges";
import { db } from "@/lib/db";
import { PHOTO_LIMIT } from "@/lib/photos";
import { VIDEO_LIMIT } from "@/lib/videos";
import { alternates } from "@/lib/langurl";
import { getLang } from "@/lib/lang";
import { faqList, pairList, publicPage, txt } from "@/lib/pages";
export const dynamic = "force-dynamic"; // prices are edited by the admin (Plan table)

export async function generateMetadata() {
  const lang = await getLang(), page = await publicPage("for-business", lang);
  return { title: page.seoTitle || "List your business and plans", description: page.metaDescription, alternates: alternates(lang, "/for-business") };
}

// What each plan really changes, read from the same tables the product uses, so this page cannot drift from the code:
// photo and video limits (lib/photos, lib/videos), campaigns and the Premium badge, advanced analytics and reports,
// and the Premium category-page slot (lib/placements). Paid plans do not change organic ranking (lib/ranking).
const ORDER = ["free", "starter", "growth", "business", "premium"];
const rows = (key: string, max: { photos: number | null; videos: number | null } | undefined) => {
  const photos = max?.photos ?? PHOTO_LIMIT[key], videos = max?.videos ?? VIDEO_LIMIT[key];
  const i = ORDER.indexOf(key);
  return [
    `Up to ${photos} photos and ${videos} video${videos > 1 ? "s" : ""}`,
    ...(i >= 3 ? ["Campaign links and promotional creatives", "Premium badge on your listing"] : []),
    ...(i >= 4 ? ["Advanced analytics, peer benchmarks and PDF/CSV reports", "Promotion requests handled by our team", "Premium placement at the top of category pages (labelled Sponsored)"] : []),
  ];
};

const STEP_ICONS = [Storefront, CheckCircle, ChatCircleText] as const;

export default async function ForBusiness() {
  const lang = await getLang();
  const [page, plans] = await Promise.all([publicPage("for-business", lang), db.plan.findMany({ orderBy: { sort: "asc" } })]);
  const c = page.content, steps = pairList(c, "stepsItems"), faqs = faqList(c, "faqs");
  const primaryLabel = txt(c, "primaryLabel"), primaryHref = txt(c, "primaryHref");
  const secondaryLabel = txt(c, "secondaryLabel"), secondaryHref = txt(c, "secondaryHref");
  const ctaButton = txt(c, "ctaButton"), ctaHref = txt(c, "ctaHref");

  return (
    <main className="space-y-20 pb-6">
      <section className="relative isolate overflow-hidden bg-pine-900 text-white">
        <Ridges seed="for-business" bare className="absolute inset-0 -z-10 size-full opacity-25" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-pine-950/80 via-pine-900/60 to-pine-950/90" />
        <div className="shell py-16 text-center md:py-24"><div className="mx-auto max-w-3xl space-y-6">
          {txt(c, "heroBadge") && <p className="mx-auto w-fit rounded-full border border-white/35 bg-white/10 px-3.5 py-2 text-xs font-bold tracking-[0.08em] uppercase">{txt(c, "heroBadge")}</p>}
          <h1 className="text-4xl leading-[1.08] font-extrabold tracking-[-0.045em] md:text-6xl">{txt(c, "heroTitle")}</h1>
          {txt(c, "heroLede") && <p className="mx-auto max-w-[54ch] text-base text-pine-50 md:text-lg">{txt(c, "heroLede")}</p>}
          <div className="flex flex-wrap justify-center gap-3">
            {primaryLabel && primaryHref && <Link href={primaryHref} className="btn-primary h-12 px-6">{primaryLabel} <ArrowRight size={16} /></Link>}
            {secondaryLabel && secondaryHref && <Link href={secondaryHref} className="btn h-12 border border-white/40 px-6 text-white hover:bg-white/10">{secondaryLabel}</Link>}
          </div>
        </div></div>
      </section>

      {!!steps.length && (
        <section className="shell space-y-8">
          <div className="max-w-2xl space-y-2">
            {txt(c, "stepsEyebrow") && <p className="eyebrow">{txt(c, "stepsEyebrow")}</p>}
            <h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl">{txt(c, "stepsHeading")}</h2>
          </div>
          <ol className="grid gap-4 md:grid-cols-3">
            {steps.map((item, i) => {
              const Icon = STEP_ICONS[i % STEP_ICONS.length];
              return <li key={i} className="rounded-[1.125rem] border border-gray-200 p-6"><span className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-full bg-orange-100 font-mono font-bold text-orange-700">{i + 1}</span><Icon size={22} className="text-green-600" /></span><h3 className="mt-4 font-bold text-pine-800">{item.a}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{item.b}</p></li>;
            })}
          </ol>
        </section>
      )}

      <section id="pricing" className="scroll-mt-32 bg-snow py-16">
        <div className="shell space-y-8">
          <div className="max-w-2xl space-y-2">
            {txt(c, "pricingEyebrow") && <p className="eyebrow">{txt(c, "pricingEyebrow")}</p>}
            <h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl">{txt(c, "pricingHeading")}</h2>
            {txt(c, "pricingIntro") && <p className="text-gray-600">{txt(c, "pricingIntro")}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {plans.map((p) => (
              <article key={p.key} className={`flex flex-col rounded-[1.125rem] border bg-white p-6 ${p.key === "premium" ? "border-pine-800" : "border-gray-200"}`}>
                <h3 className="font-bold text-pine-800">{p.name}</h3>
                <p className="mt-3"><span className="font-mono text-3xl font-semibold tracking-tight text-ink">{p.pricePaise ? `₹${(p.pricePaise / 100).toLocaleString("en-IN")}` : "Free"}</span>
                  {p.pricePaise > 0 && <span className="block text-xs text-gray-500">for {p.months === 12 ? "a year" : `${p.months} months`}</span>}</p>
                <ul className="mt-5 flex-1 space-y-2.5 text-sm text-gray-700">
                  {rows(p.key, p).map((r) => <li key={r} className="flex gap-2"><Check size={16} weight="bold" className="mt-0.5 shrink-0 text-green-600" />{r}</li>)}
                </ul>
                <Link href="/register" className={`mt-6 h-11 ${p.pricePaise ? "btn-ghost" : "btn-primary"}`}>{p.pricePaise ? "Start free, upgrade later" : "List free"}</Link>
              </article>
            ))}
          </div>
          {txt(c, "pricingNote") && <p className="text-xs text-gray-500">{txt(c, "pricingNote")}</p>}
        </div>
      </section>

      {!!faqs.length && (
        <section className="shell space-y-8">
          <div className="max-w-2xl space-y-2">
            {txt(c, "faqEyebrow") && <p className="eyebrow">{txt(c, "faqEyebrow")}</p>}
            <h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl">{txt(c, "faqHeading")}</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-2">{faqs.map((f, i) => <article key={i} className="panel p-6"><h3 className="font-bold text-pine-800">{f.q}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{f.a}</p></article>)}</div>
        </section>
      )}

      {(txt(c, "ctaHeading") || txt(c, "ctaText") || (ctaButton && ctaHref)) && (
        <section className="shell"><div className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-pine-800 p-8 text-white md:p-10">
          <div className="max-w-xl space-y-2"><h2 className="text-2xl font-extrabold tracking-tight md:text-3xl">{txt(c, "ctaHeading")}</h2><p className="text-pine-100">{txt(c, "ctaText")}</p></div>
          {ctaButton && ctaHref && <Link href={ctaHref} className="btn-primary h-12 px-6">{ctaButton} <ArrowRight size={16} /></Link>}</div></section>
      )}
    </main>
  );
}
