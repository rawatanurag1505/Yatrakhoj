"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

// Sidebar for every page under /dashboard/<id>. A screen is a path, or the dashboard path plus ?s=<screen>.
export default function DashNav({ items }: { items: { label: string; href: string; count?: number; external?: boolean }[] }) {
  const path = usePathname(), s = useSearchParams().get("s"), here = s ? `${path}?s=${s}` : path;
  return (
    <nav aria-label="Business sections" className="flex gap-1 overflow-x-auto rounded-2xl bg-pine-800 p-2 text-sm text-pine-100 lg:grid lg:overflow-visible lg:p-3">
      {items.map((i) => {
        const on = !i.external && here === i.href;
        return <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined} {...(i.external && { target: "_blank" })}
          className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 whitespace-nowrap hover:bg-white/10 hover:text-white ${on ? "bg-white/15 font-bold text-white shadow-[inset_3px_0_var(--color-orange-500)]" : ""}`}>
          {i.label}{!!i.count && <span className="rounded-full bg-orange-500 px-1.5 text-[10px] font-extrabold text-pine-900">{i.count}</span>}</Link>;
      })}
    </nav>
  );
}
