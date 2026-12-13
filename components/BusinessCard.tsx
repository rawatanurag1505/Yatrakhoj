import Link from "@/components/L";
import { isVerified } from "@/lib/verification";
import { MapPin, Star, WhatsappLogo } from "@phosphor-icons/react/dist/ssr";
import { photoUrl } from "@/lib/photos";
import { nm, tr, type Lang } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import Ridges from "./Ridges";
import { stockPhoto } from "@/lib/stock";
import SaveHeart from "./SaveHeart";

// every list that renders cards uses this include, so the cover photo is always there
export const cardInclude = { category: true, destination: true, photos: { orderBy: { position: "asc" }, take: 1 } } as const;

export type B = { id: number; slug: string; name: string; nameHi?: string | null; featured?: boolean; recommended: boolean; verifiedUntil: Date | null; rating: number; reviewCount: number; priceFrom: number | null; plan: string; category: { slug: string; name: string; nameHi?: string | null }; destination: { name: string; nameHi?: string | null }; photos: { file: string; alt: string }[] };
// `slot` = shown in a paid placement: it always carries the Sponsored label (FEAT-02, no switch) and its clicks are counted
export default async function BusinessCard({ b, i = 0, slot }: { b: B; i?: number; slot?: string }) {
  const lang = await getLang(), cover = b.photos[0], stock = cover ? null : stockPhoto(b.category.slug, b.id);
  return (
    <div className="relative">
    <Link href={`/business/${b.slug}`} {...(slot && { "data-track": "placement_click", "data-bid": b.id, "data-slot": slot })}
      className={`group rise lift block overflow-hidden rounded-[1.125rem] border bg-white ${slot ? "border-amber-300/80" : "border-gray-200"}`} style={{ "--i": i } as React.CSSProperties}>
      <div className="relative aspect-[4/3] overflow-hidden bg-gray-100">
        {cover
          ? <img src={photoUrl(cover.file, true)} alt={cover.alt} loading="lazy" className="size-full object-cover transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.04]" />
          : stock ? <img src={stock.src} alt={tr(lang, "Representative photo")} loading="lazy" className="size-full object-cover transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.04]" />
          : <Ridges seed={b.slug} className="size-full transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.04]" />}
        {!cover && !stock && <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-gray-700">{tr(lang, "No photos yet")}</span>}
        {stock && <span className="absolute bottom-3 left-3 max-w-[calc(100%-5rem)] rounded-lg bg-white/90 px-2.5 py-1 text-xs leading-tight font-medium text-gray-700">{tr(lang, "Representative photo")}<span className="block truncate text-[10px] font-normal text-gray-500">{stock.credit}</span></span>}
        <span className="absolute top-3 left-3 rounded-full border border-white/50 bg-white/80 px-2.5 py-1 text-xs font-medium text-gray-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur">{nm(lang, b.category)}</span>
        <span className="absolute top-3 right-3 flex gap-1.5"><Badges b={b} sponsored={!!slot} lang={lang} /></span>
      </div>
      <div className="space-y-2 p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="leading-snug font-bold tracking-tight text-pine-800 group-hover:text-orange-600">{nm(lang, b)}</h3>
          <Stars b={b} lang={lang} />
        </div>
        <div className="flex items-center justify-between text-sm text-gray-500">
          <span className="flex items-center gap-1"><MapPin size={14} />{nm(lang, b.destination)}</span>
          {b.priceFrom ? <span>{tr(lang, "from")} <b className="font-mono font-semibold text-ink">₹{b.priceFrom.toLocaleString("en-IN")}</b></span> : null}
        </div>
      </div>
    </Link>
    <Link href={`/business/${b.slug}#enquire`} aria-label={`${tr(lang, "Enquire on WhatsApp")}: ${b.name}`} className="btn-ghost mt-2 flex h-10 w-full justify-center text-sm"><WhatsappLogo size={16} weight="fill" className="text-green-600" />{tr(lang, "Enquire on WhatsApp")}</Link>
    <div className="pointer-events-none absolute inset-x-0 top-0 aspect-[4/3]"><SaveHeart id={b.id} slug={b.slug} name={b.name} /></div>
    </div>
  );
}

// FEAT-01/PROF-06 badges. Sponsored = paid placement; Premium = Business or Premium plan; Recommended = editorial, never sold;
// Verified = documents and location checked by YatraKhoj (VER-08), shown while the yearly verification is current
export const Badges = ({ b, sponsored = false, lang = "en" }: { b: { plan: string; recommended: boolean; featured?: boolean; verifiedUntil: Date | null }; sponsored?: boolean; lang?: Lang }) => {
  const pill = "rounded-full px-2.5 py-1 font-mono text-[10px] tracking-widest uppercase";
  return <>
    {isVerified(b) && <span className={`${pill} bg-pine-50 text-pine-800 ring-1 ring-pine-700/20`} title="Documents and location checked by YatraKhoj">{tr(lang, "✓ YatraKhoj Verified")}</span>}
    {sponsored && <span className={`${pill} bg-amber-100 text-amber-900`}>{tr(lang, "Sponsored")}</span>}
    {b.featured && <span className={`${pill} bg-orange-100 text-orange-900`}>{tr(lang, "Featured")}</span>}
    {b.recommended && <span className={`${pill} bg-pine-700 text-white`} title="Picked by the YatraKhoj team. Never paid for.">{tr(lang, "Recommended")}</span>}
    {(b.plan === "premium" || b.plan === "business") && <span className={`${pill} bg-ink/85 text-white`}>{tr(lang, "Premium")}</span>}
  </>;
};

export const Stars = ({ b, lang = "en" }: { b: { rating: number; reviewCount: number }; lang?: Lang }) =>
  b.reviewCount
    ? <span className="flex shrink-0 items-center gap-1 font-mono text-sm"><Star size={14} weight="fill" className="text-amber-500" />{b.rating.toFixed(1)}<span className="text-gray-400">({b.reviewCount})</span></span>
    : <span className="shrink-0 rounded-full bg-pine-50 px-2 py-0.5 text-xs font-medium text-pine-700">{tr(lang, "New")}</span>;

// empty state shared by every listing page
export const NoListings = ({ title, children }: { title: string; children?: React.ReactNode }) => (
  <div className="grid place-items-center gap-3 rounded-[1.75rem] border border-dashed border-gray-300 px-6 py-16 text-center">
    <Ridges seed={title} className="h-20 w-32 rounded-2xl" />
    <p className="font-semibold tracking-tight">{title}</p>
    <div className="max-w-sm text-sm text-gray-500">{children}</div>
  </div>
);
