import Link from "@/components/L";
import { CaretRight } from "@phosphor-icons/react/dist/ssr";

// Breadcrumb + title band shared by listing pages
export default function PageHead({ crumbs, eyebrow, title, children }: { crumbs: [string, string][]; eyebrow?: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="space-y-5 pt-8 pb-10 md:pt-12">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-gray-500">
        {crumbs.map(([label, href], i) => (
          <span key={href} className="flex items-center gap-1.5">
            {i > 0 && <CaretRight size={12} className="text-gray-400" />}
            {i < crumbs.length - 1 ? <Link href={href} className="hover:text-ink">{label}</Link> : <span className="text-gray-700">{label}</span>}
          </span>
        ))}
      </nav>
      {eyebrow && <p className="eyebrow rise">{eyebrow}</p>}
      <h1 className="rise text-4xl leading-[1.08] font-extrabold tracking-[-0.04em] text-pine-800 md:text-5xl" style={{ "--i": 1 } as React.CSSProperties}>{title}</h1>
      {children && <div className="rise" style={{ "--i": 2 } as React.CSSProperties}>{children}</div>}
    </div>
  );
}
