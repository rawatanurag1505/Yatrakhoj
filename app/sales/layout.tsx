import { ArrowsClockwise, ChartBar, Kanban, Megaphone, Storefront } from "@phosphor-icons/react/dist/ssr";
import NavLink from "@/components/NavLink";
import { requireSales } from "@/lib/admin";

export const metadata = { title: "Sales", robots: { index: false, follow: false } };

export default async function SalesLayout({ children }: { children: React.ReactNode }) {
  await requireSales();
  const nav = [["Pipeline", "/sales", Kanban], ["Renewals", "/sales/renewals", ArrowsClockwise], ["Assisted listings", "/sales/listings", Storefront], ["Promotions", "/sales/promotions", Megaphone], ["Reports", "/sales/reports", ChartBar]] as const;
  // same frame as the admin workspace: a quiet rail, one scrolling row on a phone
  return (
    <div data-workspace className="shell grid gap-6 py-6 lg:grid-cols-[190px_minmax(0,1fr)] lg:gap-8 lg:py-8">
      <aside className="min-w-0 lg:sticky lg:top-20 lg:self-start">
        <nav aria-label="Sales" className="flex gap-1 overflow-x-auto border-b border-gray-200 pb-2 text-sm lg:block lg:space-y-0.5 lg:border-r lg:border-b-0 lg:pr-4 lg:pb-0">
          <p className="hidden px-3 pb-1 text-xs font-semibold text-gray-500 lg:block">Sales CRM</p>
          {nav.map(([label, href, Icon]) => (
            <NavLink key={href} href={href} exact={href === "/sales"} className="flex items-center gap-2.5 rounded-lg px-3 py-2 whitespace-nowrap text-gray-700 hover:bg-gray-100 hover:text-pine-900 aria-[current=page]:bg-pine-800 aria-[current=page]:font-semibold aria-[current=page]:text-white">
              <Icon size={17} />{label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
