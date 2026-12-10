"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const GROUPS: [string, [string, string][]][] = [
  ["Overview", [["Dashboard", "/admin"]]],
  ["Directory", [["Approvals", "/admin/approvals"], ["Businesses", "/admin/businesses"], ["Destinations", "/admin/destinations"], ["Categories", "/admin/categories"], ["Verification", "/verify"]]],
  ["Commercial", [["Payments", "/admin/payments"], ["Coupons", "/admin/coupons"], ["Referrals", "/admin/referrals"], ["Placements", "/admin/placements"]]],
  ["Growth", [["Templates", "/admin/templates"], ["Broadcast", "/admin/broadcast"], ["Posts", "/admin/posts"], ["Alerts", "/admin/alerts"], ["Benchmarks", "/admin/benchmarks"], ["Messages", "/admin/messages"]]],
  ["Platform", [["Users", "/admin/users"], ["Audit log", "/admin/audit"]]],
];

// Navy sidebar from the admin design: grouped on a wide screen, one scrolling row on a phone. The current page is marked with the orange stripe.
export default function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="flex gap-1 overflow-x-auto rounded-2xl bg-pine-800 p-2 text-sm text-pine-100 lg:block lg:overflow-visible lg:p-3">
      {GROUPS.map(([group, items]) => (
        <div key={group} className="flex gap-1 lg:mb-4 lg:block lg:last:mb-0">
          <p className="hidden px-3 pt-2 pb-1.5 text-[10px] font-extrabold tracking-[0.15em] text-pine-300 uppercase lg:block">{group}</p>
          {items.map(([label, href]) => {
            const on = href === "/admin" ? path === href : path.startsWith(href);
            return <Link key={href} href={href} aria-current={on ? "page" : undefined}
              className={`block rounded-lg px-3 py-2 whitespace-nowrap hover:bg-white/10 hover:text-white ${on ? "bg-white/15 font-bold text-white shadow-[inset_3px_0_var(--color-orange-500)]" : ""}`}>{label}</Link>;
          })}
        </div>
      ))}
    </nav>
  );
}
