import { REVIEW_REASONS } from "@/lib/reviews";
import Captcha from "@/components/Captcha";
import { captchaKey } from "@/lib/captcha";
import Link from "@/components/L";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Camera, Check, Globe, MapPin, NavigationArrow, Phone, SealCheck, Star } from "@phosphor-icons/react/dist/ssr";
import { Badges, Stars } from "@/components/BusinessCard";
import { isVerified } from "@/lib/verification";
import EnquiryForm from "@/components/EnquiryForm";
import Nearby from "@/components/Nearby";
import ReportListing from "@/components/ReportListing";
import ShareButton from "@/components/ShareButton";
import { closure } from "@/lib/closure";
import { follow } from "@/lib/redirects";
import { rows } from "@/lib/destination";
import JsonLd, { breadcrumbs } from "@/components/JsonLd";
import PageHead from "@/components/PageHead";
import TravelAlerts from "@/components/TravelAlerts";
import SaveToTrip from "@/components/SaveToTrip";
import Ridges from "@/components/Ridges";
import { stockPhoto } from "@/lib/stock";
import Track from "@/components/Track";
import { db } from "@/lib/db";
import { rateOn, todayIst } from "@/lib/bookings";
import { fieldsFor } from "@/lib/enquiry";
import { getLang } from "@/lib/lang";
import { ds, nm, tr } from "@/lib/i18n";
import { alternates } from "@/lib/langurl";
import { photoUrl } from "@/lib/photos";
import { embedUrl, posterUrl, videoUrl } from "@/lib/videos";
import VideoEmbed from "@/components/VideoEmbed";
import { aspectsFor, MAX_REVIEW_PHOTOS } from "@/lib/reviews";
import { DAYS, DAY_NAME, openLabel, parseHours, windowText } from "@/lib/hours";
import { currentUser, permsFor } from "@/lib/session";
import { replyToReview, reportReview, submitReview } from "./actions";
import { attrFields, kmBetween, parseAttrs, priceText } from "@/lib/attributes";
import { choices } from "@/lib/choices";
export const dynamic = "force-dynamic";
const H2 = "text-2xl font-extrabold tracking-[-0.03em] text-pine-800";

const load = cache((slug: string) => db.business.findFirst({
  where: { slug, status: "approved" },
  include: {
    category: true, destination: true, alsoIn: { select: { name: true, nameHi: true, slug: true } }, locality: true, photos: { orderBy: { position: "asc" } }, videos: { where: { status: "ready" }, orderBy: { createdAt: "asc" } },
    reviews: { where: { status: "published" }, orderBy: { createdAt: "desc" }, include: { user: { select: { name: true, photo: true } } } },
  },
}));

// schema.org type by category group; everything else is a plain LocalBusiness
const LD_TYPE: Record<string, string> = { Stay: "LodgingBusiness", Food: "Restaurant", Travel: "TravelAgency" };

type P = { params: Promise<{ slug: string }>; searchParams: Promise<{ msg?: string; room?: string; package?: string }> };

export async function generateMetadata({ params }: P) {
  const b = await load((await params).slug);
  if (!b) return {};
  const lang = await getLang(), hi = lang === "hi", name = nm(lang, b), description = ds(lang, b).slice(0, 160);
  return {
    title: b.seoTitle ? b.seoTitle : hi ? `${name} - ${nm(lang, b.destination)} में ${nm(lang, b.category)}` : `${b.name} - ${b.category.name} in ${b.destination.name}`,
    description,
    alternates: alternates(lang, `/business/${b.slug}`),
    ...(b.seoDescription && { description: b.seoDescription }),
    openGraph: { title: name, description, ...(hi && { locale: "hi_IN" }), images: b.photos[0] ? [photoUrl(b.photos[0].file)] : [] },
  };
}

// Tailwind needs whole class names, so these are spelled out: on desktop the strip skips the photos already in the grid
const HIDE: Record<number, string> = { 1: "md:[&>a:nth-child(-n+1)]:hidden", 2: "md:[&>a:nth-child(-n+2)]:hidden", 3: "md:[&>a:nth-child(-n+3)]:hidden", 4: "md:[&>a:nth-child(-n+4)]:hidden" };

const StarRow = ({ n, size = 14 }: { n: number; size?: number }) => (
  <span className="flex gap-0.5" aria-label={`${n} out of 5`}>{[1, 2, 3, 4, 5].map((s) => <Star key={s} size={size} weight="fill" className={s <= n ? "text-amber-500" : "text-gray-200"} />)}</span>
);

export default async function Profile({ params, searchParams }: P) {
  const [b, user, sp] = await Promise.all([params.then((p) => load(p.slug)), currentUser(), searchParams]);
  if (!b) { await follow(`/business/${(await params).slug}`); notFound(); }
  const lang = await getLang();
  const pinned = b.lat != null && b.lng != null;
  const map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pinned ? `${b.lat},${b.lng}` : b.name + " " + b.destination.name)}`;
  const price = priceText(b.priceFrom, b.priceTo, b.category.groupName), attrs = parseAttrs(b.attrs);
  const km = pinned ? kmBetween({ lat: b.lat!, lng: b.lng! }, b.destination) : null;
  // BIZ-04: only the fields this category has, in their defined order, skipping empty ones
  const fields = attrFields(b.category.groupName, await choices()), amenityField = fields.find((f) => f.key === "amenities");
  const amenities = Array.isArray(attrs.amenities) ? (attrs.amenities as string[]) : [];
  const SECTIONS = ["amenities", "policies", "packages", "itinerary", "inclusions", "exclusions"]; // shown as their own sections below
  const list = (k: string) => (Array.isArray(attrs[k]) ? (attrs[k] as string[]) : []);
  const today = todayIst();
  const units = b.category.groupName === "Stay" ? await db.unit.findMany({ where: { businessId: b.id }, orderBy: { pricePaise: "asc" }, include: { rates: { where: { toDay: { gte: today } }, orderBy: { fromDay: "asc" } } } }) : [];
  const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;
  const date = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const packages = list("packages").map((l) => l.split("|").map((x) => x.trim())), itinerary = list("itinerary").map((l) => { const i = l.indexOf(":"); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : [l, ""]; });
  const details = fields.filter((f) => !SECTIONS.includes(f.key)).flatMap((f) => { const v = attrs[f.key]; if (v == null) return [];
    return [[f.label, Array.isArray(v) ? v.join(", ") : f.kind === "number" ? (f.unit === "₹" ? `₹${v}` : `${v} ${f.unit ?? ""}`.trim()) : String(v)] as const]; });
  // DASH-06: a closure beats the weekly hours
  // the owner's contact preference: "none" keeps the phone number off the page altogether
  const takesCalls = b.calls !== "none", callHours = takesCalls && b.calls ? `${tr(lang, "Calls:")} ${windowText(b.calls).replace(" to ", " – ")}` : "";
  const hours = parseHours(b.hours), shut = closure(b), openNow = shut ? { open: false, text: shut } : openLabel(hours);
  const mine = user && (await db.review.findUnique({ where: { businessId_userId: { businessId: b.id, userId: user.id } } }));
  const can = user ? await permsFor(user, b) : new Set();
  const isOwner = can.has("reviews"); // owner, admin, or staff allowed to reply
  const isTeam = can.size > 0; // owner, admin or any staff: can't review this business
  const aspectNames = aspectsFor(b.category.groupName);
  const myAspects: Record<string, number> = mine ? JSON.parse(mine.aspects) : {};
  // average per sub-rating over published reviews that rated it
  const aspectAvg = aspectNames.map((a) => {
    const v = b.reviews.map((r) => (JSON.parse(r.aspects) as Record<string, number>)[a]).filter(Boolean);
    return [a, v.length ? v.reduce((x, y) => x + y, 0) / v.length : 0, v.length] as const;
  }).filter(([, , n]) => n > 0);
  const dist = [5, 4, 3, 2, 1].map((s) => [s, b.reviews.filter((r) => r.rating === s).length] as const);
  const [cover, ...gallery] = b.photos, stock = cover ? null : stockPhoto(b.category.slug, b.id);
  const many = gallery.length >= 3, tiles = gallery.slice(0, many ? 4 : 2), more = gallery.slice(tiles.length);
  const word = b.rating >= 4.5 ? "Excellent" : b.rating >= 4 ? "Very good" : b.rating >= 3 ? "Good" : "Rated";
  const noun = { Stay: "stay", Transport: "service", Travel: "operator", Food: "place" }[b.category.groupName] ?? "business";
  const hostWord = { Stay: "Your local host", Travel: "Meet your local operator" }[b.category.groupName] ?? "Meet the owner";
  const crumbs: [string, string][] = [[tr(lang, "Home"), "/"], [nm(lang, b.destination), `/${b.destination.slug}`], [nm(lang, b.category), `/${b.destination.slug}/${b.category.slug}`], [nm(lang, b), `/business/${b.slug}`]];

  return (
    <main className="shell pb-28 lg:pb-0">
      <TravelAlerts destinationId={b.destinationId} lang={lang} className="mt-6" />
      <JsonLd data={{
        "@type": LD_TYPE[b.category.groupName] ?? "LocalBusiness", name: b.name, description: b.description, telephone: takesCalls ? b.phone : undefined,
        url: new URL(`/business/${b.slug}`, process.env.SITE_URL ?? "http://localhost:3000").href,
        address: { "@type": "PostalAddress", streetAddress: b.address, addressLocality: b.locality?.name ?? b.destination.name, addressRegion: "Uttarakhand", addressCountry: "IN" },
        ...(b.photos.length && { image: b.photos.map((p) => new URL(photoUrl(p.file), process.env.SITE_URL ?? "http://localhost:3000").href) }),
        ...(price && { priceRange: price }),
        ...(pinned && { geo: { "@type": "GeoCoordinates", latitude: b.lat, longitude: b.lng } }),
        ...(Array.isArray(attrs.amenities) && { amenityFeature: attrs.amenities.map((name) => ({ "@type": "LocationFeatureSpecification", name, value: true })) }),
        ...(typeof attrs.checkIn === "string" && { checkinTime: attrs.checkIn }), ...(typeof attrs.checkOut === "string" && { checkoutTime: attrs.checkOut }),
        // VER-08: the verification as a credential awarded by YatraKhoj, with its dates
        ...(isVerified(b) && { hasCredential: { "@type": "EducationalOccupationalCredential", credentialCategory: "YatraKhoj Verified", recognizedBy: { "@type": "Organization", name: "YatraKhoj" }, dateCreated: b.verifiedAt!.toISOString().slice(0, 10), expires: b.verifiedUntil!.toISOString().slice(0, 10) } }),
        // REV-13: only real, published reviews; omitted entirely when there are none
        ...(b.reviewCount && { aggregateRating: { "@type": "AggregateRating", ratingValue: b.rating.toFixed(1), reviewCount: b.reviewCount } }),
      }} />
      <JsonLd data={breadcrumbs(crumbs)} />
      <Track events={[{ type: "profile_view", businessId: b.id }]} />

      <PageHead crumbs={crumbs} eyebrow={`${nm(lang, b.category)} · ${b.locality ? `${nm(lang, b.locality)}, ` : ""}${nm(lang, b.destination)}`} title={nm(lang, b)}>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-gray-600">
          <span className="flex items-center gap-1.5"><MapPin size={16} />{b.address}</span>
          {b.alsoIn.length > 0 && <span className="text-sm text-gray-600">{tr(lang, "Also serves")} {b.alsoIn.map((d, i) => <span key={d.slug}>{i > 0 && ", "}<Link href={`/${d.slug}`} className="underline">{nm(lang, d)}</Link></span>)}</span>}
          <a href={map} target="_blank" rel="noopener" className="font-bold text-pine-800 hover:underline">View on map ↗</a>
          <ShareButton title={nm(lang, b)} />
          <span className="text-xs text-gray-500">{tr(lang, "Last updated")} {b.infoUpdatedAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
          {km != null && <span>{km < 1 ? "under 1" : km.toFixed(1)} km from {nm(lang, b.destination)} centre</span>}
          {/* FEAT-02: a listing in a paid slot right now is labelled on its profile too */}
          <span className="flex gap-1.5"><Badges lang={lang} b={b} sponsored={!!(await db.placement.findFirst({ where: { businessId: b.id, startsAt: { lte: new Date() }, endsAt: { gte: new Date() } } }))} /></span>
          {openNow && <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${openNow.open ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}`}>{openNow.text}</span>}
          {list("policies").some((x) => /free cancellation/i.test(x)) && <span className="rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-bold text-green-700">{tr(lang, "Free cancellation")}</span>}
          {b.recommended && <Link href="/recommended" className="text-xs text-pine-700 underline">Why recommended?</Link>}
        </div>
      </PageHead>

      {/* Gallery: one large photo and up to four tiles, like the design */}
      <div className={`rise grid gap-3 ${many ? "md:h-[420px] md:grid-cols-4 md:grid-rows-2" : tiles.length ? "md:grid-cols-[2fr_1fr]" : ""}`} style={{ "--i": 3 } as React.CSSProperties}>
        <div className={`relative overflow-hidden rounded-[1.125rem] border border-gray-200 bg-gray-100 ${many ? "aspect-[16/10] md:col-span-2 md:row-span-2 md:aspect-auto" : cover ? "aspect-[16/10]" : "aspect-[3/1] md:aspect-[5/1]"}`}>
          {cover ? <img src={photoUrl(cover.file)} alt={cover.alt} className="size-full object-cover" /> : stock ? <img src={stock.src} alt={tr(lang, "Representative photo")} className="size-full object-cover" /> : <Ridges seed={b.slug} animate className="size-full" />}
          {stock && <a href={stock.source} target="_blank" rel="noreferrer" className="absolute bottom-4 left-4 max-w-[calc(100%-2rem)] rounded-lg bg-white/90 px-3 py-1.5 text-xs font-bold text-pine-800">{tr(lang, "Representative photo")}<span className="block truncate font-normal text-gray-600">{stock.credit}</span></a>}
          {!cover && !stock && <span className="absolute bottom-4 left-4 rounded-lg bg-white/90 px-3 py-1.5 text-xs font-bold text-pine-800">{tr(lang, "No photos yet")}</span>}
          {b.photos.length > 0 && <span className="absolute bottom-4 left-4 flex items-center gap-1.5 rounded-lg bg-white/90 px-3 py-1.5 text-xs font-bold text-pine-800 backdrop-blur"><Camera size={14} />{b.photos.length} photo{b.photos.length > 1 ? "s" : ""}</span>}
        </div>
        {!!tiles.length && <div className={many ? "hidden md:contents" : "hidden gap-3 md:grid md:grid-rows-2"}>
          {tiles.map((p, i) => <a key={p.id} href={photoUrl(p.file)} className={`overflow-hidden rounded-[1.125rem] border border-gray-200 ${many && tiles.length === 3 && i === 2 ? "col-span-2" : ""}`}><img src={photoUrl(p.file, true)} alt={p.alt} loading="lazy" className="size-full object-cover transition-transform duration-700 hover:scale-105" /></a>)}
        </div>}
      </div>
      {!!(more.length || tiles.length) && (
        <div className={`mt-3 flex gap-3 overflow-x-auto pb-1 ${HIDE[tiles.length] ?? ""}`}>
          {[...tiles, ...more].map((p) => <a key={p.id} href={photoUrl(p.file)} className="shrink-0 overflow-hidden rounded-xl border border-gray-200"><img src={photoUrl(p.file, true)} alt={p.alt} loading="lazy" className="h-24 w-32 object-cover" /></a>)}
        </div>
      )}

      {/* Overview strip: rating, the first few facts, verification */}
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[1.125rem] border border-gray-200 bg-snow px-5 py-4">
        {b.reviewCount
          ? <a href="#reviews" className="flex items-center gap-3"><span className="rounded-lg bg-pine-800 px-2.5 py-1.5 font-bold text-white">{b.rating.toFixed(1)} ★</span><span><b className="block text-sm text-pine-800">{word}</b><span className="text-xs text-gray-500">Based on {b.reviewCount} review{b.reviewCount > 1 ? "s" : ""}</span></span></a>
          : <span className="flex items-center gap-3"><Stars b={b} lang={lang} /><span className="text-xs text-gray-500">No reviews yet</span></span>}
        {amenities.slice(0, 3).map((a) => <span key={a} className="flex items-center gap-1.5 text-sm text-gray-700"><Check size={16} weight="bold" className="text-green-600" />{a}</span>)}
        {price && <b className="font-mono text-sm font-semibold text-pine-800">{price}</b>}
        {isVerified(b) && <span className="ml-auto flex items-center gap-1.5 text-xs font-extrabold tracking-wider text-green-600 uppercase"><SealCheck size={16} weight="fill" />Verified {b.verifiedAt!.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", month: "short", year: "numeric" })}</span>}
      </div>

      <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-14">
          <section className="space-y-3">
            <h2 className={H2}>About this {noun}</h2>
            <p className="max-w-[65ch] text-base leading-relaxed text-gray-600 md:text-lg">{ds(lang, b)}</p>
          </section>

          {!!amenities.length && (
            <section className="space-y-4">
              <h2 className={H2}>{amenityField?.label ?? "Highlights"}</h2>
              <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">{amenities.map((a) => <li key={a} className="flex items-center gap-2.5 rounded-xl border border-gray-200 px-3.5 py-3 text-sm font-semibold text-pine-800"><Check size={16} weight="bold" className="shrink-0 text-green-600" />{a}</li>)}</ul>
            </section>
          )}

          {!!units.length && (
            <section id="rooms" className="scroll-mt-24 space-y-4">
              <h2 className={H2}>{tr(lang, "Choose your room")}</h2>
              <div className="grid gap-4 sm:grid-cols-2">{units.map((u) => { const now = rateOn(u.rates, today); return (
                <div key={u.id} className="flex flex-col justify-between gap-4 rounded-[1.125rem] border border-gray-200 p-5">
                  <div><h3 className="font-bold text-pine-800">{u.name}</h3>
                    <p className="text-sm text-gray-500">{[u.bedType, `${tr(lang, "Up to")} ${u.capacity} ${lang === "hi" ? "मेहमान" : `guest${u.capacity === 1 ? "" : "s"}`}`, u.sizeSqft && `${u.sizeSqft} sq ft`].filter(Boolean).join(" · ")}</p>
                    {!!u.features && <p className="mt-2 flex flex-wrap gap-1.5">{u.features.split(",").map((f) => <span key={f} className="rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-green-700">{f}</span>)}</p>}
                    {!!u.rates.length && <ul className="mt-3 space-y-1 border-t border-gray-100 pt-2 text-xs text-gray-600">{u.rates.map((r) => (
                      <li key={r.id} className="flex flex-wrap justify-between gap-x-3"><span><b className="font-semibold text-gray-800">{tr(lang, r.label)}</b> · {date(r.fromDay)} – {date(r.toDay)}</span><span className="font-semibold text-pine-800">{rupees(r.pricePaise)}</span></li>
                    ))}</ul>}</div>
                  <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2"><p className="text-sm text-gray-500"><b className="text-xl font-extrabold text-pine-800">{rupees(now?.pricePaise ?? u.pricePaise)}</b> {tr(lang, "per night")}{now && <span className="block text-xs">{tr(lang, now.label)} · {tr(lang, "usual rate")} {rupees(u.pricePaise)}</span>}</p>
                    <a href={`?room=${encodeURIComponent(u.name)}#enquire`} className="btn-primary h-10 px-4">{tr(lang, "Choose room")}</a></div>
                </div>); })}</div>
            </section>
          )}

          {!!packages.length && (
            <section id="packages" className="scroll-mt-24 space-y-4">
              <h2 className={H2}>{tr(lang, "Popular tour packages")}</h2>
              <p className="text-sm text-gray-500">Starting prices are indicative. The final quote depends on dates, group size and route.</p>
              <div className="grid gap-4 sm:grid-cols-2">{packages.map(([name, len, cost]) => (
                <div key={name} className="flex flex-col justify-between gap-3 rounded-[1.125rem] border border-gray-200 p-5">
                  <div><h3 className="font-bold text-pine-800">{name}</h3>{len && <p className="text-sm text-gray-500">{len}</p>}</div>
                  <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">{Number(cost) > 0 ? <p className="text-sm text-gray-500">From <b className="text-lg font-extrabold text-pine-800">₹{Number(cost).toLocaleString("en-IN")}</b>/person</p> : <span />}
                    <a href={`?package=${encodeURIComponent(name)}#enquire`} className="text-sm font-bold whitespace-nowrap text-pine-800 hover:underline">{tr(lang, "Ask about it →")}</a></div>
                </div>))}</div>
            </section>
          )}

          {!!itinerary.length && (
            <section id="itinerary" className="scroll-mt-24 space-y-4">
              <h2 className={H2}>{tr(lang, "Sample itinerary")}</h2>
              <ol className="space-y-3">{itinerary.map(([title, text], i) => (
                <li key={i} className="grid gap-1 rounded-[1.125rem] border border-gray-200 p-5 sm:grid-cols-[90px_1fr] sm:gap-4">
                  <span className="text-xs font-extrabold tracking-[0.12em] text-green-600 uppercase">Day {i + 1}</span>
                  <div><h3 className="font-bold text-pine-800">{title}</h3>{text && <p className="text-sm text-gray-600">{text}</p>}</div>
                </li>))}</ol>
              <p className="text-sm text-gray-500">Routes and timings are confirmed with the operator before you book.</p>
            </section>
          )}

          {(!!list("inclusions").length || !!list("exclusions").length) && (
            <section id="inclusions" className="scroll-mt-24 grid gap-4 sm:grid-cols-2">
              {([["What's included", "inclusions", "✓", "text-green-600"], ["Not included", "exclusions", "✕", "text-red-600"]] as const).map(([h, k, mark, tone]) => !!list(k).length && (
                <div key={k} className="space-y-3 rounded-[1.125rem] border border-gray-200 p-5"><h2 className="text-lg font-extrabold text-pine-800">{tr(lang, h)}</h2>
                  <ul className="space-y-2 text-sm text-gray-600">{list(k).map((x) => <li key={x} className="flex gap-2"><span aria-hidden className={`font-bold ${tone}`}>{mark}</span>{x}</li>)}</ul></div>))}
            </section>
          )}

          {!!list("policies").length && (
            <section id="policies" className="scroll-mt-24 space-y-3">
              <h2 className={H2}>{tr(lang, "Policies")}</h2>
              <ul className="max-w-[65ch] space-y-2 text-sm text-gray-600">{list("policies").map((x) => <li key={x} className="flex gap-2"><span aria-hidden className="font-bold text-green-600">•</span>{x}</li>)}</ul>
            </section>
          )}

          {openNow && hours && (
            <section id="hours" className="scroll-mt-24 space-y-4">
              <h2 className={H2}>{tr(lang, "Opening hours")}</h2>
              <dl className="grid max-w-md gap-x-8 gap-y-2 rounded-[1.125rem] border border-gray-200 p-5 text-sm sm:grid-cols-[max-content_1fr]">
                {DAYS.map((d) => <div key={d} className="contents"><dt className="text-gray-500">{DAY_NAME[d]}</dt><dd className={`font-semibold ${hours[d] ? "text-pine-800" : "text-gray-400"}`}>{windowText(hours[d])}</dd></div>)}
              </dl>
              <p className="text-xs text-gray-500">India time.</p>
            </section>
          )}

          {!!details.length && (
            <section className="space-y-4">
              <h2 className={H2}>Details</h2>
              <dl className="grid max-w-[65ch] gap-x-8 gap-y-3 rounded-[1.125rem] border border-gray-200 p-5 text-sm sm:grid-cols-[max-content_1fr]">
                {details.map(([k, v]) => <div key={k} className="contents"><dt className="text-gray-500">{k}</dt><dd className="font-semibold text-pine-800">{v}</dd></div>)}
              </dl>
            </section>
          )}

          {/* MEDIA-04/05: nothing preloads; uploads stream from our server, links load only on tap */}
          {!!b.videos.length && (
            <section className="space-y-3">
              <h2 className={H2}>{lang === "hi" ? "वीडियो" : "Videos"}</h2>
              <div className="grid gap-4 sm:grid-cols-2">{b.videos.map((v) => v.kind === "upload"
                ? <video key={v.id} src={videoUrl(v.ref)} poster={posterUrl(v.ref)} controls preload="none" playsInline title={v.title} className="aspect-video w-full rounded-2xl border border-gray-200/80 bg-black" />
                : <VideoEmbed key={v.id} src={embedUrl(v.kind, v.ref)} title={v.title} site={v.kind === "youtube" ? "YouTube" : "Instagram"} />)}</div>
            </section>
          )}

          {rows(b.faqs).length > 0 && (
            <section id="faqs" className="scroll-mt-24 space-y-4">
              <JsonLd data={{ "@type": "FAQPage", mainEntity: rows(b.faqs).map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }} />
              <h2 className={H2}>{tr(lang, "FAQs")}</h2>
              <div className="max-w-[65ch] divide-y divide-gray-200 rounded-[1.125rem] border border-gray-200">{rows(b.faqs).map(([q, a], i) => (
                <details key={i} className="p-4"><summary className="cursor-pointer font-bold text-pine-800">{q}</summary><p className="mt-2 text-sm text-gray-600">{a}</p></details>))}</div>
            </section>
          )}

          <section id="reviews" className="scroll-mt-24 space-y-8">
            <div className="flex items-end justify-between gap-4">
              <h2 className={H2}>{noun === "stay" ? "Guest reviews" : "Traveller reviews"}</h2>
              {!!b.reviewCount && <span className="font-mono text-sm text-gray-500">{b.reviewCount} published</span>}
            </div>
            {sp.msg && <p className="notice">{sp.msg}</p>}

            {!!b.reviewCount && (
              <div className="grid gap-8 rounded-[1.125rem] border border-gray-200 bg-white p-6 md:grid-cols-[auto_1fr_1fr] md:p-8">
                <div className="space-y-1">
                  <p className="font-mono text-5xl font-semibold tracking-tighter">{b.rating.toFixed(1)}</p>
                  <StarRow n={Math.round(b.rating)} />
                  <p className="text-xs text-gray-500">from {b.reviewCount} review{b.reviewCount > 1 ? "s" : ""}</p>
                </div>
                <div className="space-y-1.5 text-sm">
                  {dist.map(([s, n]) => (
                    <div key={s} className="flex items-center gap-3"><span className="w-3 font-mono text-gray-500">{s}</span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-orange-500" style={{ width: `${(n / b.reviewCount) * 100}%` }} /></div>
                      <span className="w-5 text-right font-mono text-gray-500">{n}</span></div>
                  ))}
                </div>
                {!!aspectAvg.length && <dl className="space-y-2.5 text-sm">
                  {aspectAvg.map(([a, avg]) => (
                    <div key={a}><div className="flex justify-between"><dt className="text-gray-600">{a}</dt><dd className="font-mono">{avg.toFixed(1)}</dd></div>
                      <div className="mt-1 h-1 rounded-full bg-gray-100"><div className="h-full rounded-full bg-green-600" style={{ width: `${(avg / 5) * 100}%` }} /></div></div>
                  ))}
                </dl>}
              </div>
            )}

            <div className="divide-y divide-gray-200">
              {b.reviews.map((r) => (
                <article key={r.id} className="space-y-3 py-6 first:pt-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className="grid size-9 place-items-center overflow-hidden rounded-full bg-pine-100 font-semibold text-pine-800">{r.user.photo ? <img src={photoUrl(r.user.photo, true)} alt="" className="size-full object-cover" /> : (r.user.name ?? "T").slice(0, 1).toUpperCase()}</span>
                    <span className="font-medium">{r.user.name ?? "Traveller"}</span>
                    <StarRow n={r.rating} size={13} />
                    <span className="font-mono text-xs text-gray-500">{r.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
                    {r.verified && <span className="flex items-center gap-1 rounded-full bg-pine-50 px-2 py-0.5 text-xs font-medium text-pine-700"><SealCheck size={13} weight="fill" />Verified enquiry</span>}
                  </div>
                  <p className="max-w-[65ch] leading-relaxed text-gray-700">{r.text}</p>
                  {r.photos && <div className="flex gap-2">{r.photos.split(",").map((f) => <a key={f} href={photoUrl(f)} className="overflow-hidden rounded-xl"><img src={photoUrl(f, true)} alt={`Photo from ${r.user.name ?? "a traveller"}'s review of ${b.name}`} loading="lazy" className="h-20 w-24 object-cover" /></a>)}</div>}
                  {r.reply && <div className="ml-1 max-w-[60ch] rounded-2xl border border-pine-100 bg-pine-50 px-4 py-3 text-sm text-gray-700"><p className="mb-1 text-xs font-semibold text-pine-800">Reply from the owner</p>{r.reply}</div>}
                  {isOwner ? (
                    <form action={replyToReview} className="flex max-w-xl gap-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="slug" value={b.slug} />
                      <label htmlFor={`reply-${r.id}`} className="sr-only">Public reply</label>
                      <input id={`reply-${r.id}`} name="reply" defaultValue={r.reply ?? ""} maxLength={1000} placeholder="Reply publicly" className="h-10 flex-1 px-3 text-sm" /><button className="btn-ghost h-10">Save reply</button></form>
                  ) : r.userId !== user?.id && (
                    <form action={reportReview}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="slug" value={b.slug} /><select name="reason" required defaultValue="" aria-label="Why report this review?" className="h-8 px-2 text-xs"><option value="" disabled>Why report it?</option>{REVIEW_REASONS.map((x) => <option key={x}>{x}</option>)}</select> <button className="text-xs text-gray-500 underline hover:text-gray-700">Report this review</button></form>
                  )}
                </article>
              ))}
            </div>
            {!b.reviews.length && <div className="rounded-[1.125rem] border border-dashed border-gray-300 px-6 py-10 text-center text-sm text-gray-500">No reviews yet. Stayed or travelled with {b.name}? Be the first to say how it went.</div>}

            {!isTeam && !user && <p><Link href={`/login?next=${encodeURIComponent(`/business/${b.slug}#reviews`)}`} className="btn-primary">Log in to write a review</Link></p>}
            {!isTeam && user && (
              <form action={submitReview} className="space-y-6 rounded-[1.125rem] border border-gray-200 bg-white p-6 md:p-8">
                <div className="space-y-1">
                  <h3 className="text-lg font-semibold tracking-tight">{mine ? "Edit your review" : "Write a review"}</h3>
                  {mine?.status === "pending" && <p className="text-sm text-amber-700">Your review is waiting for a quick check.</p>}
                </div>
                <input type="hidden" name="slug" value={b.slug} />
                <fieldset className="space-y-2"><legend className="label">Overall rating</legend>
                  <div className="flex flex-wrap gap-2">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <label key={s} className="chip cursor-pointer has-[:checked]:border-pine-800 has-[:checked]:bg-pine-800 has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-pine-400">
                        <input type="radio" name="rating" value={s} required defaultChecked={mine?.rating === s} className="sr-only" />{s}<Star size={13} weight="fill" />
                      </label>
                    ))}
                  </div>
                </fieldset>
                {!!aspectNames.length && <fieldset className="space-y-2"><legend className="label">Rate the details <span className="font-normal text-gray-500">(optional)</span></legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {aspectNames.map((a) => (
                      <label key={a} className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 px-3 py-2 text-sm">{a}
                        <select name={`aspect_${a}`} defaultValue={myAspects[a] ?? ""} className="h-8 px-2 text-sm"><option value="">-</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5</option>)}</select></label>
                    ))}
                  </div>
                </fieldset>}
                <div className="field">
                  <label htmlFor="review-text" className="label">Your experience</label>
                  <textarea id="review-text" name="text" required minLength={20} maxLength={1500} rows={5} defaultValue={mine?.text} placeholder="What was good, what wasn't, and who would you recommend it to?" className="w-full px-3.5 py-3 text-[15px]" />
                  <p className="hint">20 to 1,500 characters. No phone numbers, links or personal details.</p>
                </div>
                <div className="field">
                  <label htmlFor="review-photos" className="label">Photos <span className="font-normal text-gray-500">(optional, up to {MAX_REVIEW_PHOTOS})</span></label>
                  <input id="review-photos" type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple className="text-sm text-gray-600" />
                  <p className="hint">{mine?.photos ? "New photos replace your current ones. " : ""}Reviews with photos are checked before they appear.</p>
                </div>
                <p className="text-xs text-gray-500">By posting you agree to our <Link href="/review-guidelines" className="underline">review guidelines</Link>.</p>
                {captchaKey() && <Captcha siteKey={captchaKey()} action="review" lang={lang} />}
                <button className="btn-primary">Submit review</button>
              </form>
            )}
          </section>

          <section className="space-y-4">
            <h2 className={H2}>{hostWord}</h2>
            <div className="flex flex-wrap items-center gap-4 rounded-[1.125rem] border border-gray-200 p-5">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-pine-100 text-lg font-bold text-pine-800">{b.ownerName.slice(0, 1).toUpperCase()}</span>
              <div className="min-w-0 flex-1"><p className="font-bold text-pine-800">{b.ownerName}</p><p className="text-sm text-gray-500">Owner of {nm(lang, b)} · replies to enquiries on WhatsApp</p></div>
              <a href="#enquire" className="btn-ghost h-10">Send an enquiry</a>
            </div>
          </section>

          <section className="space-y-4">
            <h2 className={H2}>Location</h2>
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-[1.125rem] border border-gray-200 bg-snow p-5">
              <p className="flex items-start gap-2 text-gray-700"><MapPin size={20} className="mt-0.5 shrink-0 text-orange-600" /><span><b className="block text-pine-800">{b.locality ? `${nm(lang, b.locality)}, ` : ""}{nm(lang, b.destination)}</b>{b.address}</span></p>
              <a href={map} target="_blank" rel="noopener" data-track="directions_click" data-bid={b.id} className="btn-ghost h-10"><NavigationArrow size={16} />Get directions</a>
            </div>
          </section>

          <Nearby b={b} lang={lang} />
          {!isTeam && <ReportListing slug={b.slug} photos={b.photos.map((p) => ({ id: p.id, alt: p.alt }))} />}
        </div>

        {/* Sticky contact column */}
        <aside id="enquire" className="scroll-mt-24 lg:sticky lg:top-24 lg:self-start">
          <div className="panel space-y-5 p-6">
            <div className="flex items-baseline justify-between">
              <p className="text-sm text-gray-500">{price ? <span className="font-mono text-lg font-semibold text-ink">{price}</span> : "Ask for prices"}</p>
              <Stars b={b} lang={lang} />
            </div>
            <EnquiryForm lang={lang} businessId={b.id} fields={fieldsFor(b.category.groupName).map((f) => ({ ...f, label: tr(lang, f.label) }))} name={user?.name ?? ""} mobile={user?.mobile ?? ""} prefill={{ room: sp.room, package: sp.package }} />
            <SaveToTrip kind="business" refId={b.id} back={`/business/${b.slug}`} />
            <div className="grid grid-cols-2 gap-2 border-t border-gray-200 pt-5">
              {takesCalls && <a href={`tel:${b.phone}`} data-track="call_click" data-bid={b.id} className="btn-ghost"><Phone size={16} />Call</a>}
              <a href={map} target="_blank" rel="noopener" data-track="directions_click" data-bid={b.id} className={`btn-ghost ${takesCalls ? "" : "col-span-2"}`}><NavigationArrow size={16} />Directions</a>
              {b.website && <a href={b.website} target="_blank" rel="nofollow noopener" data-track="website_click" data-bid={b.id} className="btn-ghost col-span-2"><Globe size={16} />Website</a>}
              {callHours && <p className="col-span-2 text-center text-xs text-gray-500">{callHours}</p>}
            </div>
          </div>
          {/* BIZ-11: listings added by our team, not yet owned */}
          {!b.ownerId && <p className="mt-3 text-center text-sm text-gray-500">Is this your business? <Link href={`/business/${b.slug}/claim`} className="font-medium text-pine-700 underline">Claim this business</Link></p>}
        </aside>
      </div>

      {/* Mobile action bar */}
      <div className={`fixed inset-x-0 bottom-0 z-30 grid ${takesCalls ? "grid-cols-[1fr_1fr_1.4fr]" : "grid-cols-[1fr_1.4fr]"} gap-2 border-t border-gray-200 bg-paper/90 p-3 backdrop-blur-xl lg:hidden`}>
        {callHours && <p className="col-span-full -mt-1 text-center text-xs text-gray-600">{callHours}</p>}
        {takesCalls && <a href={`tel:${b.phone}`} data-track="call_click" data-bid={b.id} className="btn-ghost px-2"><Phone size={16} />Call</a>}
        <a href={map} target="_blank" rel="noopener" data-track="directions_click" data-bid={b.id} className="btn-ghost px-2"><NavigationArrow size={16} />Map</a>
        <a href="#enquire" className="btn-primary px-2">Enquire</a>
      </div>
    </main>
  );
}
