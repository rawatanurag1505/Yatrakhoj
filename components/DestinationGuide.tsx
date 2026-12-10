import Link from "@/components/L";
import JsonLd from "@/components/JsonLd";
import { db } from "@/lib/db";
import { hiddenSet, niceDay, rows, SECTIONS, weatherFor, type Section } from "@/lib/destination";
import { type Lang, nm, tr } from "@/lib/i18n";

type D = { id: number; lat: number; lng: number; howToReach: string; bestTime: string; places: string; tips: string; faqs: string; emergency: string; nearby: string; hidden: string };
const H = "text-xl font-extrabold tracking-[-0.02em] text-pine-800";
const day = (s: string) => new Date(`${s}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

// DEST-02..07: the guide blocks under a destination's listings. A block shows only when its text is filled in and an admin hasn't switched it off.
export default async function DestinationGuide({ d, lang }: { d: D; lang: Lang }) {
  const T = (s: string) => tr(lang, s), off = hiddenSet(d.hidden);
  const nearby = rows(d.nearby).map(([slug, km]) => ({ slug, km }));
  const near = nearby.length ? await db.destination.findMany({ where: { slug: { in: nearby.map((n) => n.slug) } } }) : [];
  const has: Record<Section, boolean> = { reach: !!d.howToReach, best: !!d.bestTime, places: !!d.places, tips: !!d.tips, faqs: !!d.faqs, emergency: !!d.emergency, weather: true, nearby: near.length > 0 };
  const on = (k: Section) => has[k] && !off.has(k);
  const weather = on("weather") ? await weatherFor(d.lat, d.lng) : null;
  const shown = SECTIONS.filter(([k]) => on(k));
  if (!shown.length) return null;
  const faqs = rows(d.faqs).filter((r) => r.length > 1);
  return (
    <div className="mt-16 space-y-10">
      {on("faqs") && !!faqs.length && <JsonLd data={{ "@type": "FAQPage", mainEntity: faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }} />}
      <nav aria-label={T("On this page")} className="flex flex-wrap gap-2">{shown.map(([k, label]) => <a key={k} href={`#${k}`} className="chip">{T(label)}</a>)}</nav>

      {on("reach") && (
        <section id="reach" className="scroll-mt-28 space-y-4"><h2 className={H}>{T("How to reach")}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{rows(d.howToReach).map(([mode, from, dist, time], i) => (
            <div key={i} className="rounded-[1.125rem] border border-gray-200 p-4"><p className="text-xs font-extrabold tracking-[0.12em] text-green-600 uppercase">{mode}</p>
              <p className="font-bold text-pine-800">{from}</p><p className="text-sm text-gray-600">{[dist, time && `about ${time}`].filter(Boolean).join(" · ")}</p></div>))}</div>
        </section>)}

      {on("best") && <section id="best" className="scroll-mt-28 space-y-3"><h2 className={H}>{T("Best time to visit")}</h2><p className="max-w-[65ch] text-gray-600">{d.bestTime}</p></section>}

      {on("places") && (
        <section id="places" className="scroll-mt-28 space-y-3"><h2 className={H}>{T("Places to visit")}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">{rows(d.places).map(([p], i) => { const k = p.indexOf(":"); return (
            <li key={i} className="rounded-[1.125rem] border border-gray-200 p-4"><b className="block text-pine-800">{k > 0 ? p.slice(0, k) : p}</b>{k > 0 && <span className="text-sm text-gray-600">{p.slice(k + 1).trim()}</span>}</li>); })}</ul>
        </section>)}

      {on("tips") && (
        <section id="tips" className="scroll-mt-28 space-y-3"><h2 className={H}>{T("Travel tips")}</h2>
          <ul className="max-w-[65ch] space-y-2 text-gray-600">{rows(d.tips).map(([t], i) => <li key={i} className="flex gap-2"><span aria-hidden className="font-bold text-green-600">•</span>{t}</li>)}</ul>
        </section>)}

      {on("faqs") && !!faqs.length && (
        <section id="faqs" className="scroll-mt-28 space-y-3"><h2 className={H}>{T("FAQs")}</h2>
          <div className="max-w-[65ch] divide-y divide-gray-200 rounded-[1.125rem] border border-gray-200">{faqs.map(([q, a], i) => (
            <details key={i} className="group p-4"><summary className="cursor-pointer font-bold text-pine-800">{q}</summary><p className="mt-2 text-sm text-gray-600">{a}</p></details>))}</div>
        </section>)}

      {on("emergency") && (
        <section id="emergency" className="scroll-mt-28 space-y-3"><h2 className={H}>{T("Emergency information")}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{rows(d.emergency).map(([kind, name, phone, checked], i) => (
            <div key={i} className="rounded-[1.125rem] border border-red-100 bg-red-50/40 p-4"><p className="text-xs font-extrabold tracking-[0.12em] text-red-700 uppercase">{kind}</p>
              <p className="font-bold text-pine-800">{name}</p>
              {phone && <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="font-mono text-sm font-bold text-pine-800 underline">{phone}</a>}
              {checked && <p className="mt-1 text-xs text-gray-500">{T("Checked")} {niceDay(checked)}</p>}</div>))}</div>
        </section>)}

      {on("weather") && (
        <section id="weather" className="scroll-mt-28 space-y-3"><h2 className={H}>{T("Weather")}</h2>
          {weather ? (<>
            <p className="text-gray-600"><b className="text-3xl font-extrabold text-pine-800">{weather.now.temp}°C</b> <span className="ml-1">{weather.now.sky}</span></p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">{weather.days.map((w) => (
              <div key={w.day} className="rounded-[1.125rem] border border-gray-200 p-3 text-sm"><p className="font-bold text-pine-800">{day(w.day)}</p><p className="text-gray-600">{w.sky}</p><p className="font-mono text-xs text-gray-500">{w.min}° / {w.max}°</p></div>))}</div>
            <p className="text-xs text-gray-500">{T("Updated")} {weather.now.at.replace("T", " ")} IST · open-meteo.com</p>
          </>) : <p className="text-sm text-gray-500">{T("Weather is unavailable right now. Check a local forecast before you travel.")}</p>}
        </section>)}

      {on("nearby") && (
        <section id="nearby" className="scroll-mt-28 space-y-3"><h2 className={H}>{T("Nearby destinations")}</h2>
          <div className="flex flex-wrap gap-2">{near.map((n) => <Link key={n.id} href={`/${n.slug}`} className="chip">{nm(lang, n)}<span className="font-mono text-xs text-gray-400">{nearby.find((x) => x.slug === n.slug)?.km} km</span></Link>)}</div>
        </section>)}
    </div>
  );
}
