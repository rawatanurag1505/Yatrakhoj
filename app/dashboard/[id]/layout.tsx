import Link from "next/link";
import { Bell, CaretDown, CreditCard } from "@phosphor-icons/react/dist/ssr";
import { db } from "@/lib/db";
import { ownBusinesses, permsFor, requireUser } from "@/lib/session";
import DashNav from "./DashNav";

// Shared frame for the dashboard, billing, promote and creative pages: business switcher and bell on top, the plan strip, and the sidebar.
// The pages check access themselves; if this user can't see the business the layout just renders the page, which answers 404 or sends them to sign in.
export default async function DashLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const id = Number((await params).id), user = await requireUser(`/dashboard/${Number((await params).id)}`);
  const b = Number.isInteger(id) ? await db.business.findFirst({ where: { id, ...ownBusinesses(user, "any") } }) : null;
  if (!b) return <main data-workspace className="shell py-10">{children}</main>;
  const can = await permsFor(user, b);
  const [mine, newLeads] = await Promise.all([
    db.business.findMany({ where: { OR: [{ ownerId: user.id }, { staff: { some: { userId: user.id, pending: false } } }] }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    can.has("enquiries") ? db.enquiry.count({ where: { businessId: b.id, status: "new" } }) : 0,
  ]);
  const base = `/dashboard/${b.id}`, exp = b.planExpiresAt;
  const items = [
    { label: "Home", href: base },
    ...(can.has("enquiries") ? [{ label: "Leads & enquiries", href: `${base}?s=leads`, count: newLeads }] : []),
    ...(can.has("photos") ? [{ label: "Photos & videos", href: `${base}?s=media` }] : []),
    ...(can.has("staff") ? [{ label: "Business profile", href: `${base}?s=profile` }, { label: "Promote", href: `${base}/promote` }, { label: "Plan & billing", href: `${base}/billing` }] : []),
    ...(can.has("reviews") ? [{ label: "Reviews ↗", href: `/business/${b.slug}#reviews`, external: true }] : []),
    { label: "Support", href: `/dashboard/support?biz=${b.id}` },
    { label: "Help", href: "/help", external: true },
  ];
  return (
    <main data-workspace className="shell space-y-6 py-8">
      <div className="flex flex-wrap items-center gap-3">
        <details className="relative [&[open]>summary_svg]:rotate-180">
          <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 hover:border-pine-800 [&::-webkit-details-marker]:hidden">
            <span className="grid size-8 place-items-center rounded-lg bg-green-50 font-bold text-green-600">{b.name.slice(0, 1).toUpperCase()}</span>
            <span className="text-left"><b className="block text-sm text-pine-800">{b.name}</b><span className="text-xs text-gray-500">Business account</span></span>
            <CaretDown size={12} className="ml-2 text-gray-500 transition-transform" />
          </summary>
          <div className="panel absolute left-0 z-10 mt-2 max-h-80 w-64 overflow-y-auto p-1.5 text-sm">
            {mine.map((m) => <Link key={m.id} href={`/dashboard/${m.id}`} aria-current={m.id === b.id ? "page" : undefined} className={`block truncate rounded-lg px-3 py-2 hover:bg-gray-100 ${m.id === b.id ? "font-semibold text-pine-800" : ""}`}>{m.name}</Link>)}
            <Link href="/dashboard" className="block rounded-lg px-3 py-2 text-gray-500 hover:bg-gray-100">All my businesses</Link>
          </div>
        </details>
        <Link href="/dashboard/notifications" aria-label="Notification settings" className="ml-auto grid size-11 place-items-center rounded-xl border border-gray-200 bg-white text-pine-800 hover:border-pine-800"><Bell size={20} /></Link>
      </div>
      {/* the plan strip from the design: what plan, until when, and the way to change it */}
      <div className="flex flex-wrap items-center gap-4 rounded-[1.125rem] border border-gray-200 bg-white p-4 shadow-[0_6px_24px_rgba(18,59,93,0.07)]">
        <span className="grid size-10 place-items-center rounded-xl bg-orange-100 text-orange-700"><CreditCard size={20} /></span>
        <p className="min-w-0 flex-1 text-sm"><b className="capitalize text-pine-800">{b.plan} plan</b><span className="block text-gray-500">{b.plan === "free" ? "Free forever. Upgrade for more photos, better placement and analytics." : exp ? `${exp.getTime() < Date.now() ? "Ended" : "Active until"} ${exp.toLocaleDateString("en-IN")}` : "Active"}</span></p>
        {can.has("staff") && <Link href={`${base}/billing`} className="btn-primary h-10">{b.plan === "free" ? "Upgrade" : "Renew or change"}</Link>}
      </div>
      <div className="gap-8 lg:grid lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="mb-6 lg:sticky lg:top-28 lg:mb-0 lg:self-start"><DashNav items={items} /></aside>
        <div className="min-w-0">{children}</div>
      </div>
    </main>
  );
}
