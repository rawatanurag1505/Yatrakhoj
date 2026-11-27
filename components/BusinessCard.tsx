import Link from "next/link";
import { MapPin, Star } from "@phosphor-icons/react/dist/ssr";
import { photoUrl } from "@/lib/photos";
import Ridges from "./Ridges";

// every list that renders cards uses this include, so the cover photo is always there
export const cardInclude = { category: true, destination: true, photos: { orderBy: { position: "asc" }, take: 1 } } as const;

type B = { slug: string; name: string; rating: number; reviewCount: number; priceFrom: number | null; plan: string; category: { name: string }; destination: { name: string }; photos: { file: string; alt: string }[] };
export default function BusinessCard({ b, i = 0 }: { b: B; i?: number }) {
  const cover = b.photos[0];
  return (
    <Link href={`/business/${b.slug}`} className="group rise lift block overflow-hidden rounded-[1.5rem] border border-gray-200/80 bg-white" style={{ "--i": i } as React.CSSProperties}>
      <div className="relative aspect-[4/3] overflow-hidden bg-gray-100">
        {cover
          ? <img src={photoUrl(cover.file, true)} alt={cover.alt} loading="lazy" className="size-full object-cover transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.04]" />
          : <Ridges seed={b.slug} className="size-full transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.04]" />}
        <span className="absolute top-3 left-3 rounded-full border border-white/50 bg-white/80 px-2.5 py-1 text-xs font-medium text-gray-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur">{b.category.name}</span>
        {b.plan === "premium" && <span className="absolute top-3 right-3 rounded-full bg-ink/85 px-2.5 py-1 font-mono text-[10px] tracking-widest text-white uppercase">Featured</span>}
      </div>
      <div className="space-y-2 p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="leading-snug font-semibold tracking-tight group-hover:text-pine-800">{b.name}</h3>
          <Stars b={b} />
        </div>
        <div className="flex items-center justify-between text-sm text-gray-500">
          <span className="flex items-center gap-1"><MapPin size={14} />{b.destination.name}</span>
          {b.priceFrom ? <span>from <b className="font-mono font-semibold text-ink">₹{b.priceFrom.toLocaleString("en-IN")}</b></span> : null}
        </div>
      </div>
    </Link>
  );
}

export const Stars = ({ b }: { b: { rating: number; reviewCount: number } }) =>
  b.reviewCount
    ? <span className="flex shrink-0 items-center gap-1 font-mono text-sm"><Star size={14} weight="fill" className="text-amber-500" />{b.rating.toFixed(1)}<span className="text-gray-400">({b.reviewCount})</span></span>
    : <span className="shrink-0 rounded-full bg-pine-50 px-2 py-0.5 text-xs font-medium text-pine-700">New</span>;

// empty state shared by every listing page
export const NoListings = ({ title, children }: { title: string; children?: React.ReactNode }) => (
  <div className="grid place-items-center gap-3 rounded-[1.75rem] border border-dashed border-gray-300 px-6 py-16 text-center">
    <Ridges seed={title} className="h-20 w-32 rounded-2xl" />
    <p className="font-semibold tracking-tight">{title}</p>
    <div className="max-w-sm text-sm text-gray-500">{children}</div>
  </div>
);
