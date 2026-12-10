import Link from "@/components/L";
import { ArrowUpRight, Compass, Handshake, Leaf, Lightbulb, MagnifyingGlass, Mountains } from "@phosphor-icons/react/dist/ssr";
import { iconFor } from "@/components/categoryIcon";
import Ridges from "@/components/Ridges";
import { db } from "@/lib/db";
import { nm } from "@/lib/i18n";
import { alternates } from "@/lib/langurl";
import { getLang } from "@/lib/lang";

export async function generateMetadata() {
  return { title: "About YatraKhoj", description: "YatraKhoj helps travellers find local stays, taxis, treks and guides in the Himalayas, and helps local businesses be found.", alternates: alternates(await getLang(), "/about") };
}

const h2 = "text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl";
const Head = ({ k, t, p }: { k: string; t: string; p?: string }) => <div className="max-w-2xl space-y-2"><p className="eyebrow">{k}</p><h2 className={h2}>{t}</h2>{p && <p className="text-gray-600">{p}</p>}</div>;

const TRUST = [[Compass, "Explore with ease", "Find services for your trip"], [Handshake, "Connect locally", "Discover local businesses"], [MagnifyingGlass, "Make informed choices", "Compare your options"], [Mountains, "Travel meaningfully", "Discover local experiences"]] as const;
const VALUES = [[Handshake, "Local connections", "Help travellers discover the people and businesses that bring a destination to life."], [MagnifyingGlass, "Clarity & transparency", "Encourage clear service information, open communication and informed choices."], [Leaf, "Respect for place", "Celebrate local culture, landscapes, communities and thoughtful travel."], [Lightbulb, "Useful discovery", "Make it easier to explore relevant services, compare options and contact providers."]] as const;
const STEPS = [["Explore services", "Browse travel categories and discover businesses, stays, rides, tours and experiences for your destination."], ["Compare & enquire", "Review the available information, clarify your requirements and contact providers to ask about services and pricing."], ["Plan with confidence", "Confirm details directly with the provider, including availability, inclusions, payment and cancellation terms."]];
const FAQ = [["What is YatraKhoj?", "A travel discovery directory that helps travellers find local travel businesses and contact them directly."], ["Which services can travellers discover?", "Hotels, homestays, taxis, tour operators, trekking services, guides, restaurants and other local travel experiences."], ["How can a traveller confirm a booking?", "Contact the provider to confirm availability, final pricing, payment methods, inclusions and cancellation terms."], ["Can a local business join YatraKhoj?", "Yes. Use “List your business” to create a listing, or contact the team to learn about listing options."]];

export default async function About() {
  const [lang, cats] = [await getLang(), await db.category.findMany({ where: { active: true }, orderBy: { name: "asc" }, include: { _count: { select: { businesses: { where: { status: "approved" } } } } } })];
  return (
    <main className="space-y-20 pb-6">
      <section className="shell grid items-center gap-10 pt-10 md:grid-cols-[1.1fr_1fr] md:pt-14">
        <div className="space-y-5">
          <p className="eyebrow">About YatraKhoj</p>
          <h1 className="text-4xl leading-[1.08] font-extrabold tracking-[-0.04em] text-pine-800 md:text-5xl">Every journey deserves the <span className="text-orange-600">right discovery.</span></h1>
          <p className="max-w-[52ch] text-gray-600">YatraKhoj is a travel discovery platform built to bring travellers closer to the local people, places and services that make every journey memorable.</p>
          <div className="flex flex-wrap gap-3"><a href="#services" className="btn-primary">Discover what we do <ArrowUpRight size={16} /></a><Link href="/register" className="btn-ghost">For travel businesses</Link></div>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-gray-700">{["Discover local services", "Connect with providers", "Travel with clarity"].map((t) => <li key={t}><span className="mr-1.5 text-green-600">✓</span>{t}</li>)}</ul>
        </div>
        <div className="relative aspect-[5/4] overflow-hidden rounded-3xl"><Ridges seed="about-hero" className="size-full" />
          <div className="absolute inset-x-5 bottom-5 rounded-2xl bg-white/95 p-4 shadow-lg"><p className="font-bold text-pine-800" lang="hi">हर यात्रा की सही खोज</p><p className="text-xs text-gray-500">Discover the Himalayas. Connect locally.</p></div></div>
      </section>

      <section className="shell grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TRUST.map(([I, t, s]) => <div key={t} className="flex items-center gap-3 rounded-[1.125rem] border border-gray-200 p-4"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-green-50 text-green-600"><I size={22} /></span><div><p className="text-sm font-bold text-pine-800">{t}</p><p className="text-xs text-gray-500">{s}</p></div></div>)}
      </section>

      <section id="story" className="shell grid items-center gap-10 md:grid-cols-2">
        <div className="relative aspect-[5/4] overflow-hidden rounded-3xl"><Ridges seed="about-story" className="size-full" /><p className="absolute bottom-4 left-4 rounded-xl bg-white/95 px-4 py-2 text-sm text-gray-600"><b className="text-pine-800">Local at heart.</b> Curious by nature.</p></div>
        <div className="space-y-4 text-gray-600">
          <p className="eyebrow">Our story</p>
          <h2 className={h2}>Travel is better when you discover the people behind the place.</h2>
          <p>Every destination has a story. It lives in the homestay hosted by a local family, the driver who knows the mountain roads, the guide who shares a hidden trail, and the restaurant serving regional flavours.</p>
          <p>YatraKhoj is designed to help travellers discover these local services in one place. We bring together travel-related businesses and people planning their next journey, making it easier to explore options and enquire directly with the people who run them.</p>
          <p>Inspired by the spirit of the Himalayas (warm hospitality, rich culture and memorable journeys), our ambition is to make local travel discovery easier across destinations.</p>
          <blockquote className="rounded-2xl border border-gray-200 bg-snow p-5 text-sm"><span lang="hi" className="font-bold text-pine-800">“हर यात्रा की सही खोज”</span> — helping every traveller find a better way to discover, connect and explore.</blockquote>
        </div>
      </section>

      <section className="shell space-y-8">
        <Head k="Our purpose" t="What guides our journey" p="We want travel discovery to feel more connected, transparent and welcoming, for travellers and local businesses alike." />
        <div className="grid gap-4 md:grid-cols-2">
          <article className="rounded-3xl bg-pine-800 p-8 text-white"><Compass size={28} className="text-orange-300" /><h3 className="mt-4 text-xl font-bold">Our mission</h3><p className="mt-2 text-pine-100">To make it easier for travellers to discover local travel services and connect with service providers, while helping local businesses become more visible to people planning a trip.</p></article>
          <article className="rounded-3xl bg-snow p-8"><Mountains size={28} className="text-green-600" /><h3 className="mt-4 text-xl font-bold text-pine-800">Our vision</h3><p className="mt-2 text-gray-600">To build a trusted travel discovery network where local hospitality, authentic experiences and responsible tourism can thrive, one destination and one connection at a time.</p></article>
        </div>
      </section>

      <section className="shell space-y-8">
        <Head k="What matters to us" t="Our values, at every step" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{VALUES.map(([I, t, p]) => <article key={t} className="panel p-6"><I size={26} className="text-orange-600" /><h3 className="mt-3 font-bold text-pine-800">{t}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{p}</p></article>)}</div>
      </section>

      <section id="services" className="shell scroll-mt-32 space-y-8">
        <Head k="Explore with YatraKhoj" t="One platform. Many ways to travel." p="Discover the services that can help bring your trip together." />
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-7">
          {cats.map((c, i) => {
            const I = iconFor(c.name);
            return (
              <Link key={c.id} href={`/search?q=${encodeURIComponent(c.name)}`} className="lift rounded-[1.125rem] border border-gray-200 bg-white px-3 py-5 text-center">
                <span className={`mx-auto mb-3 grid size-[52px] place-items-center rounded-2xl ${i % 2 ? "bg-orange-100 text-orange-600" : "bg-green-50 text-green-600"}`}><I size={26} /></span>
                <h3 className="text-sm font-bold text-pine-800">{nm(lang, c)}</h3>
                <p className="mt-1 text-[11px] text-gray-500">{c._count.businesses} listing{c._count.businesses === 1 ? "" : "s"}</p>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="shell scroll-mt-32 space-y-8">
        <Head k="How it works" t="From discovery to connection" p="A simple journey for travellers and local service providers." />
        <ol className="grid gap-4 md:grid-cols-3">{STEPS.map(([t, p], i) => <li key={t} className="rounded-[1.125rem] border border-gray-200 p-6"><span className="grid size-9 place-items-center rounded-full bg-orange-100 font-mono font-bold text-orange-700">{i + 1}</span><h3 className="mt-3 font-bold text-pine-800">{t}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{p}</p></li>)}</ol>
      </section>

      <section className="shell"><div className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-pine-800 p-8 text-white md:p-10">
        <div className="max-w-xl space-y-2"><h2 className="text-2xl font-extrabold tracking-tight md:text-3xl">Are you a local travel business?</h2><p className="text-pine-100">Help more travellers discover your services. List your hotel, homestay, taxi, tour or restaurant and get enquiries straight to your phone.</p></div>
        <Link href="/register" className="btn-primary h-12 px-6">Become a partner <ArrowUpRight size={16} /></Link></div></section>

      <section className="shell space-y-8">
        <Head k="Good to know" t="Frequently asked questions" />
        <div className="grid gap-4 md:grid-cols-2">{FAQ.map(([q, a]) => <article key={q} className="panel p-6"><h3 className="font-bold text-pine-800">{q}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{a}</p></article>)}</div>
      </section>
    </main>
  );
}
