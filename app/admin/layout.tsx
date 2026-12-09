import Link from "next/link";
import { requireAdmin } from "@/lib/admin";

export const metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const nav = [["Dashboard", "/admin"], ["Approvals", "/admin/approvals"], ["Businesses", "/admin/businesses"], ["Payments", "/admin/payments"], ["Templates", "/admin/templates"], ["Placements", "/admin/placements"], ["Alerts", "/admin/alerts"], ["Destinations", "/admin/destinations"], ["Broadcast", "/admin/broadcast"], ["Posts", "/admin/posts"], ["Coupons", "/admin/coupons"], ["Referrals", "/admin/referrals"], ["Messages", "/admin/messages"], ["Benchmarks", "/admin/benchmarks"], ["Verification", "/verify"], ["Users", "/admin/users"], ["Audit log", "/admin/audit"]];
  return (
    <div className="shell max-w-6xl py-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <p className="eyebrow">Admin console</p>
        <nav className="-mx-1 flex gap-1 overflow-x-auto rounded-full border border-gray-200 bg-white p-1 text-sm">
          {nav.map(([label, href]) => <Link key={href} href={href} className="rounded-full px-3.5 py-1.5 whitespace-nowrap text-gray-600 hover:bg-gray-100 hover:text-ink">{label}</Link>)}
        </nav>
      </div>
      {children}
    </div>
  );
}
