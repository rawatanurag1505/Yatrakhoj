import Link from "next/link";
import { requireSales } from "@/lib/admin";

export const metadata = { title: "Sales", robots: { index: false, follow: false } };

export default async function SalesLayout({ children }: { children: React.ReactNode }) {
  await requireSales();
  const nav = [["Pipeline", "/sales"], ["Renewals", "/sales/renewals"], ["Assisted listings", "/sales/listings"], ["Promotions", "/sales/promotions"], ["Reports", "/sales/reports"]];
  return (
    <div className="shell max-w-6xl py-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <p className="eyebrow">Sales CRM</p>
        <nav className="-mx-1 flex gap-1 overflow-x-auto rounded-full border border-gray-200 bg-white p-1 text-sm">
          {nav.map(([label, href]) => <Link key={href} href={href} className="rounded-full px-3.5 py-1.5 whitespace-nowrap text-gray-600 hover:bg-gray-100 hover:text-ink">{label}</Link>)}
        </nav>
      </div>
      {children}
    </div>
  );
}
