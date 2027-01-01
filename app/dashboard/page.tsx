import ClearDraft from "@/components/ClearDraft";
import Link from "next/link";
import { ArrowRight, Plus } from "@phosphor-icons/react/dist/ssr";
import Ridges from "@/components/Ridges";
import StatusPill from "@/components/StatusPill";
import { db } from "@/lib/db";
import { photoUrl } from "@/lib/photos";
import { requireUser } from "@/lib/session";
import { otpOn } from "@/lib/auth";
import { answerInvite, myInvites } from "@/lib/staff";
import { revalidatePath } from "next/cache";
export const dynamic = "force-dynamic";
async function answer(fd: FormData) {
  "use server";
  const user = await requireUser("/dashboard");
  await answerInvite(user, Number(fd.get("bid")), fd.get("ok") === "1");
  revalidatePath("/dashboard");
}

export default async function MyBusinesses({ searchParams }: { searchParams: Promise<{ submitted?: string; msg?: string }> }) {
  const user = await requireUser("/dashboard");
  const invites = await myInvites(user.id);
  const [list, sp] = await Promise.all([
    db.business.findMany({ where: { OR: [{ ownerId: user.id }, { staff: { some: { userId: user.id, pending: false } } }] }, include: { category: true, destination: true, photos: { orderBy: { position: "asc" }, take: 1 }, _count: { select: { enquiries: { where: { status: "new" } } } } } }),
    searchParams,
  ]);
  const submitted = sp.submitted && <>
    <ClearDraft name="yk_register_draft" />
    <p role="status" className="notice border-pine-200 bg-pine-50 text-pine-900">Submitted. Your listing goes live once our team approves it, usually within a day.</p>
    {sp.msg && <p role="alert" className="notice">A photo was not added. {sp.msg} Open your listing and add it under Photos.</p>}
  </>;
  const help = <p className="text-sm text-gray-600">New here? <Link href="/help" className="font-semibold text-pine-700 underline">Read the short guides</Link> (English and हिन्दी). Stuck? <Link href="/dashboard/support" className="font-semibold text-pine-700 underline">Ask support</Link>.</p>;
  return (
    <main className="shell space-y-8 py-8 lg:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-gray-200 pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight text-pine-900">My businesses</h1>
          {help}
        </div>
        {!!list.length && <Link href="/register" className="btn-primary h-10"><Plus size={16} />List a business</Link>}
      </div>
      {submitted}
      {invites.map((i) => (
        <div key={i.id} className="notice flex flex-wrap items-center justify-between gap-3">
          <p><b>{i.business.name}</b> asked you to join as staff.{otpOn() && !user.mobileVerifiedAt && " Log in with a mobile code first to accept."}</p>
          <div className="flex gap-2">{([["1", "Accept"], ["0", "Decline"]] as const).map(([v, label]) => (
            <form key={v} action={answer}><input type="hidden" name="bid" value={i.businessId} /><input type="hidden" name="ok" value={v} /><button className="btn-ghost h-9 px-4">{label}</button></form>))}</div>
        </div>
      ))}
      {list.length ? (
        <ul className="divide-y divide-gray-200 border-b border-gray-200">
          {list.map((b, i) => (
            <li key={b.id} className="rise" style={{ "--i": i } as React.CSSProperties}>
              <Link href={`/dashboard/${b.id}`} className="group flex items-center gap-4 rounded-xl px-2 py-4 hover:bg-gray-50">
                {b.photos[0] ? <img src={photoUrl(b.photos[0].file, true)} alt="" className="size-16 shrink-0 rounded-xl object-cover" /> : <Ridges seed={b.slug} className="size-16 shrink-0 rounded-xl" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-lg font-bold tracking-tight text-pine-900">{b.name}</span>
                  <span className="block text-sm text-gray-500">{b.category.name} · {b.destination.name}{b.ownerId !== user.id && " · you're staff"}</span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-2">
                    <StatusPill status={b.status} />
                    {b._count.enquiries > 0 && <span className="rounded-full bg-orange-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-orange-800">{b._count.enquiries} new lead{b._count.enquiries > 1 ? "s" : ""}</span>}
                  </span>
                </span>
                <ArrowRight size={18} className="shrink-0 text-gray-400 transition-transform group-hover:translate-x-1" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
          <section className="space-y-5">
            <h2 className="max-w-md text-3xl leading-tight font-extrabold tracking-tight text-pine-900">Put your business where travellers are looking</h2>
            <p className="max-w-[55ch] text-gray-600">List your homestay, taxi or guide service. It&apos;s free, and enquiries come to your WhatsApp.</p>
            <Link href="/register" className="btn-primary h-12 w-fit px-6"><Plus size={16} />List a business</Link>
          </section>
          <ol className="divide-y divide-gray-200 border-t-2 border-pine-900">
            {[["Fill in your details", "Name, category, destination and address, with a WhatsApp number."], ["We check it", "Your listing goes live once our team approves it, usually within a day."], ["Enquiries reach you", "Travellers message you on WhatsApp, with no middleman."]].map(([t, d], i) => (
              <li key={t} className="flex gap-4 py-4"><span className="font-mono text-lg font-semibold text-orange-700">{i + 1}</span>
                <span><span className="block font-bold text-pine-900">{t}</span><span className="text-sm text-gray-600">{d}</span></span></li>
            ))}
          </ol>
        </div>
      )}
    </main>
  );
}
