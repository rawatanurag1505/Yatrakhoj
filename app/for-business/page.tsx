import Link from "@/components/L";
import { ArrowRight, ChatCircleText, Check, CheckCircle, Storefront } from "@phosphor-icons/react/dist/ssr";
import Ridges from "@/components/Ridges";
import { db } from "@/lib/db";
import { GRACE_DAYS, GST_RATE } from "@/lib/payments";
import { PHOTO_LIMIT } from "@/lib/photos";
import { VIDEO_LIMIT } from "@/lib/videos";
import { REFERRAL_PCT } from "@/lib/referrals";
import { alternates } from "@/lib/langurl";
import { getLang } from "@/lib/lang";
export const dynamic = "force-dynamic"; // prices are edited by the admin (Plan table)

export async function generateMetadata() {
  return { title: "List your business and plans", description: "List your homestay, taxi, trek or guide service on YatraKhoj for free. Plans from free to Premium for more photos, better placement and analytics.", alternates: alternates(await getLang(), "/for-business") };
}

// What each plan really changes, read from the same tables the product uses, so this page cannot drift from the code:
// photo and video limits (lib/photos, lib/videos), the search-ranking boost (lib/enquiry), and the gates on campaigns, creatives and analytics.
const ORDER = ["free", "starter", "growth", "business", "premium"];
const RANK = ["Standard", "Slightly higher", "Higher", "High", "Highest"];
const rows = (key: string, max: { photos: number | null; videos: number | null } | undefined) => {
  const photos = max?.photos ?? PHOTO_LIMIT[key], videos = max?.videos ?? VIDEO_LIMIT[key];
  const i = ORDER.indexOf(key);
  return [
    `Up to ${photos} photos and ${videos} video${videos > 1 ? "s" : ""}`,
    `${RANK[i]} placement in search results`,
    ...(i >= 3 ? ["Campaign links and promotional creatives", "Premium badge on your listing"] : []),
    ...(i >= 4 ? ["Advanced analytics, peer benchmarks and PDF/CSV reports", "Promotion requests handled by our team"] : []),
  ];
};

const STEPS = [[Storefront, "List it free", "Add your photos, prices and what you offer. It takes about two minutes."], [CheckCircle, "We check it", "Our team approves every listing, usually within a day, so travellers can trust it."], [ChatCircleText, "Enquiries on WhatsApp", "Travellers message you directly. No commission, no middleman."]] as const;
const FAQ = [
  ["Is listing really free?", "Yes. The Free plan has no time limit and no commission on what travellers book with you."],
  ["Why pay for a plan?", "Paid plans let you show more photos and videos, rank higher in search, and unlock campaigns and analytics. Your listing works without them."],
  ["Is GST included?", `Prices are before GST. ${GST_RATE}% GST is added at checkout and shown on your invoice.`],
  ["What happens when a plan ends?", `Everything stays on for ${GRACE_DAYS} extra days. After that the listing moves to Free and the Free plan limits apply.`],
  ["Can I upgrade later?", "Yes. When you move to a higher plan you pay only the price difference for the months left in your current term."],
  ["Can I renew automatically?", "Yes, once you have a paid plan you can turn on auto-renewal from the billing page and switch it off any time."],
  ["Do you offer discounts?", `Coupons from our team apply at checkout, and a business that refers another gets ${REFERRAL_PCT}% off a renewal when the new business buys its first plan.`],
];

export default async function ForBusiness() {
  const plans = await db.plan.findMany({ orderBy: { sort: "asc" } });
  return (
    <main className="space-y-20 pb-6">
      <section className="relative isolate overflow-hidden bg-pine-900 text-white">
        <Ridges seed="for-business" bare className="absolute inset-0 -z-10 size-full opacity-25" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-pine-950/80 via-pine-900/60 to-pine-950/90" />
        <div className="shell py-16 text-center md:py-24"><div className="mx-auto max-w-3xl space-y-6">
          <p className="mx-auto w-fit rounded-full border border-white/35 bg-white/10 px-3.5 py-2 text-xs font-bold tracking-[0.08em] uppercase">For homestays, taxis, treks and guides</p>
          <h1 className="text-4xl leading-[1.08] font-extrabold tracking-[-0.045em] md:text-6xl">Get enquiries straight to your WhatsApp.</h1>
          <p className="mx-auto max-w-[54ch] text-base text-pine-50 md:text-lg">List your business free on YatraKhoj. Travellers planning the Garhwal yatra find you, compare you and message you directly.</p>
          <div className="flex flex-wrap justify-center gap-3"><Link href="/register" className="btn-primary h-12 px-6">List your business free <ArrowRight size={16} /></Link><a href="#pricing" className="btn h-12 border border-white/40 px-6 text-white hover:bg-white/10">See plans</a></div>
        </div></div>
      </section>

      <section className="shell space-y-8">
        <div className="max-w-2xl space-y-2"><p className="eyebrow">How it works</p><h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl">From listing to first enquiry</h2></div>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map(([I, t, d], i) => <li key={t} className="rounded-[1.125rem] border border-gray-200 p-6"><span className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-full bg-orange-100 font-mono font-bold text-orange-700">{i + 1}</span><I size={22} className="text-green-600" /></span><h3 className="mt-4 font-bold text-pine-800">{t}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{d}</p></li>)}
        </ol>
      </section>

      <section id="pricing" className="scroll-mt-32 bg-snow py-16">
        <div className="shell space-y-8">
          <div className="max-w-2xl space-y-2"><p className="eyebrow">Plans and pricing</p><h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl">Start free. Upgrade when it pays.</h2>
            <p className="text-gray-600">Prices are per business, before {GST_RATE}% GST. Every plan, including Free, gets enquiries on WhatsApp.</p></div>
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
          <p className="text-xs text-gray-500">Each plan includes everything in the plans before it. You buy a plan from your dashboard once your listing is approved.</p>
        </div>
      </section>

      <section className="shell space-y-8">
        <div className="max-w-2xl space-y-2"><p className="eyebrow">Good to know</p><h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl">Frequently asked questions</h2></div>
        <div className="grid gap-4 md:grid-cols-2">{FAQ.map(([q, a]) => <article key={q} className="panel p-6"><h3 className="font-bold text-pine-800">{q}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{a}</p></article>)}</div>
      </section>

      <section className="shell"><div className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-pine-800 p-8 text-white md:p-10">
        <div className="max-w-xl space-y-2"><h2 className="text-2xl font-extrabold tracking-tight md:text-3xl">Ready to be found?</h2><p className="text-pine-100">It is free to list, and you can add a plan any time.</p></div>
        <Link href="/register" className="btn-primary h-12 px-6">List your business <ArrowRight size={16} /></Link></div></section>
    </main>
  );
}
