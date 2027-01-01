"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { GearSix, ChartBar, ChartLineUp, CreditCard, FileText, FolderSimple, Gauge, Image as Templates, Key, ListChecks, MapPin, Megaphone, Newspaper, PaperPlaneTilt, SealCheck, SlidersHorizontal, SquaresFour, Storefront, Tag, UsersThree, UserPlus, Star, ClockCounterClockwise, EnvelopeSimple, ArrowsLeftRight, ChatCircleText, type Icon } from "@phosphor-icons/react";

const ICONS: Record<string, Icon> = { Settings: GearSix, Dashboard: SquaresFour, Approvals: ListChecks, Businesses: Storefront, Destinations: MapPin, Categories: FolderSimple, Verification: SealCheck, Payments: CreditCard, Coupons: Tag, Referrals: UserPlus, Placements: Star, Templates, Broadcast: PaperPlaneTilt, Posts: Newspaper, Comments: ChatCircleText, Pages: FileText, Alerts: Megaphone, Benchmarks: ChartLineUp, Ranking: SlidersHorizontal, Analytics: ChartBar, Messages: EnvelopeSimple, Redirects: ArrowsLeftRight, Users: UsersThree, Roles: Key, "Audit log": ClockCounterClockwise };

const GROUPS: [string, [string, string, string][]][] = [
  ["Overview", [["Dashboard", "/admin", "dashboard"]]],
  ["Directory", [["Approvals", "/admin/approvals", "approvals"], ["Businesses", "/admin/businesses", "businesses"], ["Destinations", "/admin/destinations", "destinations"], ["Categories", "/admin/categories", "categories"], ["Verification", "/verify", "super"]]],
  ["Commercial", [["Payments", "/admin/payments", "payments"], ["Coupons", "/admin/coupons", "coupons"], ["Referrals", "/admin/referrals", "referrals"], ["Placements", "/admin/placements", "placements"]]],
  ["Growth", [["Templates", "/admin/templates", "templates"], ["Broadcast", "/admin/broadcast", "broadcast"], ["Posts", "/admin/posts", "posts"], ["Comments", "/admin/comments", "posts"], ["Pages", "/admin/pages", "pages"], ["Alerts", "/admin/alerts", "alerts"], ["Benchmarks", "/admin/benchmarks", "benchmarks"], ["Ranking", "/admin/ranking", "ranking"], ["Analytics", "/admin/analytics", "analytics"], ["Messages", "/admin/messages", "messages"], ["Redirects", "/admin/redirects", "seo"]]],
  ["Platform", [["Users", "/admin/users", "super"], ["Roles", "/admin/roles", "super"], ["Audit log", "/admin/audit", "super"], ["Settings", "/admin/settings", "super"]]],
];

// A quiet rail: grouped on a wide screen, one scrolling row on a phone. `waiting` counts listings awaiting approval.
export default function AdminNav({ areas, waiting }: { areas: string[] | "all"; waiting: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="flex gap-1 overflow-x-auto border-b border-gray-200 pb-2 text-sm lg:block lg:overflow-visible lg:border-b-0 lg:pr-4 lg:pb-0">
      {GROUPS.map(([group, all]) => [group, all.filter(([, , need]) => areas === "all" || areas.includes(need))] as const).filter(([, items]) => items.length).map(([group, items]) => (
        <div key={group} className="flex gap-1 lg:mb-5 lg:block lg:space-y-0.5 lg:last:mb-0">
          <p className="hidden px-3 pb-1 text-xs font-semibold text-gray-500 lg:block">{group}</p>
          {items.map(([label, href]) => {
            const on = href === "/admin" ? path === href : path.startsWith(href), I = ICONS[label] ?? Gauge;
            return <Link key={href} href={href} aria-current={on ? "page" : undefined}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 whitespace-nowrap ${on ? "bg-pine-800 font-semibold text-white" : "text-gray-700 hover:bg-gray-100 hover:text-pine-900"}`}>
              <I size={17} weight={on ? "fill" : "regular"} />{label}
              {label === "Approvals" && waiting > 0 && <span className="ml-auto rounded-full bg-orange-500 px-1.5 font-mono text-[11px] font-semibold text-white">{waiting}<span className="sr-only"> waiting</span></span>}
            </Link>;
          })}
        </div>
      ))}
    </nav>
  );
}
