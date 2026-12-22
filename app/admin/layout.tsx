import { requireAdmin } from "@/lib/admin";
import { areasOf } from "@/lib/roles";
import { db } from "@/lib/db";
import AdminNav from "./AdminNav";

export const metadata = { title: "Admin", robots: { index: false, follow: false } };

// Admin frame: the site header carries the account and notifications; approvals waiting are counted on the sidebar item.
// Don't add loading.tsx here, under /dashboard or under /sales: with one, a form's redirect often never appeared in the
// production build (Next 15.5.27; the save worked, the page didn't change). Retest that before bringing one back.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireAdmin("any"), areas = areasOf(u);
  const waiting = areas === "all" || areas.includes("approvals") ? await db.business.count({ where: { status: "pending" } }) : 0;
  return (
    <div data-workspace className="shell py-6 lg:py-8">
      <div className="grid gap-6 lg:grid-cols-[190px_minmax(0,1fr)] lg:gap-8">
        <aside className="min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:border-r lg:border-gray-200 lg:[scrollbar-color:var(--color-gray-300)_transparent] lg:[scrollbar-width:thin]"><AdminNav areas={areas} waiting={waiting} /></aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
