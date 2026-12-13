import ClearDraft from "@/components/ClearDraft";
import Link from "next/link";
import { ArrowRight, Plus } from "@phosphor-icons/react/dist/ssr";
import Ridges from "@/components/Ridges";
import StatusPill from "@/components/StatusPill";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
export const dynamic = "force-dynamic";
export default async function MyBusinesses({ searchParams }: { searchParams: Promise<{ submitted?: string }> }) {
  const user = await requireUser("/dashboard");
  const [list, sp] = await Promise.all([
    db.business.findMany({ where: { OR: [{ ownerId: user.id }, { staff: { some: { userId: user.id } } }] }, include: { category: true, destination: true, _count: { select: { enquiries: { where: { status: "new" } } } } } }),
    searchParams,
  ]);
  return (
    <main className="shell max-w-5xl space-y-8 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2"><p className="eyebrow">Dashboard</p><h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.035em] md:text-4xl">My businesses</h1>
          <p className="text-sm text-gray-600">New here? <Link href="/help" className="font-medium text-pine-700 underline">Read the short guides</Link> (English and हिन्दी).</p></div>
        <Link href="/register" className="btn-primary h-10"><Plus size={16} />List a business</Link>
      </div>
      {sp.submitted && <ClearDraft name="yk_register_draft" />}
      {sp.submitted && <p className="notice border-pine-200 bg-pine-50 text-pine-900">Submitted. Your listing goes live once our team approves it, usually within a day.</p>}
      {list.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {list.map((b, i) => (
            <Link key={b.id} href={`/dashboard/${b.id}`} style={{ "--i": i } as React.CSSProperties} className="group rise lift flex gap-4 rounded-[1.5rem] border border-gray-200/80 bg-white p-4">
              <Ridges seed={b.slug} className="size-20 shrink-0 rounded-2xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="truncate font-semibold tracking-tight group-hover:text-pine-800">{b.name}</h2>
                  <ArrowRight size={16} className="mt-1 shrink-0 text-gray-400 transition-transform group-hover:translate-x-0.5" />
                </div>
                <p className="text-sm text-gray-500">{b.category.name} · {b.destination.name}{b.ownerId !== user.id && " · you're staff"}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill status={b.status} />
                  {b._count.enquiries > 0 && <span className="rounded-full bg-pine-800 px-2.5 py-0.5 font-mono text-xs text-white">{b._count.enquiries} new lead{b._count.enquiries > 1 ? "s" : ""}</span>}
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="grid place-items-center gap-3 rounded-[1.75rem] border border-dashed border-gray-300 px-6 py-16 text-center">
          <p className="font-semibold tracking-tight">No businesses yet</p>
          <p className="max-w-sm text-sm text-gray-500">List your homestay, taxi or guide service. It&apos;s free, and enquiries come to your WhatsApp.</p>
          <Link href="/register" className="btn-primary mt-2 h-10"><Plus size={16} />List a business</Link>
        </div>
      )}
    </main>
  );
}
