import Link from "next/link";
import { Bell } from "@phosphor-icons/react/dist/ssr";
import { requireAdmin } from "@/lib/admin";
import { areasOf } from "@/lib/roles";
import { db } from "@/lib/db";
import AdminNav from "./AdminNav";

export const metadata = { title: "Admin", robots: { index: false, follow: false } };

// Admin frame from the design: a top bar (workspace, approvals bell, who is signed in) over the sidebar and the page.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireAdmin("any"), areas = areasOf(u);
  const waiting = areas === "all" || areas.includes("approvals") ? await db.business.count({ where: { status: "pending" } }) : 0;
  return (
    <div className="shell max-w-7xl space-y-6 py-8">
      <div className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3">
        <p className="text-sm font-bold text-pine-800">YatraKhoj <span className="font-normal text-gray-400">/</span> <span className="font-normal text-gray-500">Admin workspace</span></p>
        <Link href="/" className="ml-auto text-sm text-gray-500 hover:text-ink">View site</Link>
        <Link href="/admin/approvals" aria-label={`${waiting} listings waiting for approval`} className="relative grid size-10 place-items-center rounded-xl border border-gray-200 text-pine-800 hover:border-pine-800">
          <Bell size={20} />{waiting > 0 && <span className="absolute -top-1.5 -right-1.5 rounded-full bg-orange-500 px-1.5 text-[10px] font-extrabold text-pine-900">{waiting}</span>}
        </Link>
        <span title={u.name ?? u.mobile} className="grid size-10 place-items-center rounded-full bg-pine-800 text-xs font-bold text-white">{(u.name ?? "A").slice(0, 2).toUpperCase()}</span>
      </div>
      <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-8">
        <aside className="min-w-0 lg:sticky lg:top-28 lg:self-start"><AdminNav areas={areas} /></aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
