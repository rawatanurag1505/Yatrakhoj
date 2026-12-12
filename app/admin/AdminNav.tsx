"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const GROUPS: [string, [string, string, string][]][] = [
  ["Overview", [["Dashboard", "/admin", "dashboard"]]],
  ["Directory", [["Approvals", "/admin/approvals", "approvals"], ["Businesses", "/admin/businesses", "businesses"], ["Destinations", "/admin/destinations", "destinations"], ["Categories", "/admin/categories", "categories"], ["Verification", "/verify", "super"]]],
  ["Commercial", [["Payments", "/admin/payments", "payments"], ["Coupons", "/admin/coupons", "coupons"], ["Referrals", "/admin/referrals", "referrals"], ["Placements", "/admin/placements", "placements"]]],
  ["Growth", [["Templates", "/admin/templates", "templates"], ["Broadcast", "/admin/broadcast", "broadcast"], ["Posts", "/admin/posts", "posts"], ["Alerts", "/admin/alerts", "alerts"], ["Benchmarks", "/admin/benchmarks", "benchmarks"], ["Messages", "/admin/messages", "messages"], ["Redirects", "/admin/redirects", "seo"]]],
  ["Platform", [["Users", "/admin/users", "super"], ["Roles", "/admin/roles", "super"], ["Audit log", "/admin/audit", "super"]]],
];

// Navy sidebar from the admin design: grouped on a wide screen, one scrolling row on a phone. The current page is marked with the orange stripe.
export default function AdminNav({ areas }: { areas: string[] | "all" }) {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="flex gap-1 overflow-x-auto rounded-2xl bg-pine-800 p-2 text-sm text-pine-100 lg:block lg:overflow-visible lg:p-3">
      {GROUPS.map(([group, all]) => [group, all.filter(([, , need]) => areas === "all" || areas.includes(need))] as const).filter(([, items]) => items.length).map(([group, items]) => (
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
