import { MapPin, WhatsappLogo } from "@phosphor-icons/react/dist/ssr";
import Link from "@/components/L";
import { nm, tr } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { photoUrl } from "@/lib/photos";
import { Badges, Stars, type B } from "./BusinessCard";
import Ridges from "./Ridges";
import { stockPhoto } from "@/lib/stock";
import SaveHeart from "./SaveHeart";

// the list-view twin of BusinessCard: same facts and actions, one per row, so names and prices line up for comparing
export default async function BusinessRow({ b, i = 0, slot, note }: { b: B; i?: number; slot?: string; note?: React.ReactNode }) {
  const lang = await getLang(), cover = b.photos[0], stock = cover ? null : stockPhoto(b.category.slug, b.id), href = `/business/${b.slug}`;
  const track = slot ? { "data-track": "placement_click", "data-bid": b.id, "data-slot": slot } : {};
  return (
    <article className="rise grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-3 py-4 sm:grid-cols-[11rem_minmax(0,1fr)_auto]" style={{ "--i": i } as React.CSSProperties}>
      <div className="relative self-start">
        <Link href={href} {...track} tabIndex={-1} aria-hidden className="group block aspect-[4/3] overflow-hidden rounded-xl bg-gray-100">
          {cover
            ? <img src={photoUrl(cover.file, true)} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
            : stock ? <img src={stock.src} alt="" loading="lazy" className="size-full object-cover" />
            : <Ridges seed={b.slug} className="size-full" />}
        </Link>
        <div className="pointer-events-none absolute inset-0 [&_button]:size-8 [&_form]:right-1.5 [&_form]:bottom-1.5"><SaveHeart id={b.id} slug={b.slug} name={b.name} /></div>
      </div>
      <div className="min-w-0 space-y-1.5">
        <h3 className="font-bold leading-snug tracking-tight break-words"><Link href={href} {...track} className="text-pine-800 hover:text-orange-600">{nm(lang, b)}</Link></h3>
        <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-gray-500"><MapPin size={14} />{nm(lang, b.destination)} · {nm(lang, b.category)}{note && <span>· {note}</span>}</p>
        {stock && <p className="text-xs text-gray-500">{tr(lang, "Representative photo")}: {stock.credit}</p>}
        <div className="flex flex-wrap items-center gap-1.5"><Stars b={b} lang={lang} /><Badges b={b} sponsored={!!slot} lang={lang} /></div>
      </div>
      <div className="col-span-2 flex items-center justify-between gap-3 sm:col-span-1 sm:flex-col sm:items-end sm:justify-center">
        <p className="text-sm text-gray-500">{b.priceFrom ? <>{tr(lang, "from")} <b className="font-mono text-lg font-semibold text-ink">₹{b.priceFrom.toLocaleString("en-IN")}</b></> : null}</p>
        <Link href={`${href}#enquire`} aria-label={`${tr(lang, "Enquire on WhatsApp")}: ${b.name}`} className="btn-ghost h-10 px-4 text-sm"><WhatsappLogo size={16} weight="fill" className="text-green-600" />{tr(lang, "Enquire on WhatsApp")}</Link>
      </div>
    </article>
  );
}
