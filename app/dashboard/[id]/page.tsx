import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowSquareOut, CaretDown, CreditCard, Question } from "@phosphor-icons/react/dist/ssr";
import StatusPill from "@/components/StatusPill";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { currentUser, ownBusinesses, permsFor, requireUser } from "@/lib/session";
import { PERIODS, type Period } from "@/lib/analytics";
import { fmtIst, istInput, istLocal } from "@/lib/crm";
import { attention } from "@/lib/leads";
import Analytics from "./Analytics";
import Campaigns from "./Campaigns";
import Photos from "./Photos";
import Videos from "./Videos";
import Social from "./Social";
import Locality from "./Locality";
import Details from "./Details";
import Units from "./Units";
import Verification from "./Verification";
import Staff from "./Staff";
export const dynamic = "force-dynamic";
const STATUSES = ["new", "contacted", "interested", "follow-up", "booked", "lost", "closed"];
async function setStatus(fd: FormData) {
  "use server";
  const user = await currentUser();
  const status = String(fd.get("status"));
  if (!user || !STATUSES.includes(status)) return;
  // scoped through owner/staff permission, so a forged id for another business updates nothing
  await db.enquiry.updateMany({ where: { id: Number(fd.get("id")), business: ownBusinesses(user, "enquiries") }, data: { status } });
  revalidatePath(`/dashboard/${fd.get("bid")}`);
}
// ENQ-12: private notes and a follow-up date per lead; Done clears the date. Same permission scope as setStatus.
async function saveNote(fd: FormData) {
  "use server";
  const user = await currentUser();
  if (!user) return;
  // Done is its own form (a clicked button's name/value doesn't reach server actions here, see admin/Act.tsx): it clears only the date
  const data = fd.get("clear") ? { followUpAt: null } : { note: String(fd.get("note") ?? "").trim().slice(0, 1000), followUpAt: istInput(String(fd.get("at") ?? "")) };
  await db.enquiry.updateMany({ where: { id: Number(fd.get("id")), business: ownBusinesses(user, "enquiries") }, data });
  revalidatePath(`/dashboard/${fd.get("bid")}`);
}
export default async function Dashboard({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; p?: string }> }) {
  const id = Number((await params).id);
  const user = await requireUser(`/dashboard/${id}`);
  const b = await db.business.findFirst({ where: { id, ...ownBusinesses(user, "any") }, include: { destination: { select: { name: true } }, category: true } });
  if (!b) notFound(); // same response for "not yours" and "doesn't exist"
  const can = await permsFor(user, b);
  // traveller contact details are only loaded for people allowed to see leads
  const enquiries = can.has("enquiries") ? await db.enquiry.findMany({ where: { businessId: b.id }, orderBy: { createdAt: "desc" } }) : [];
  const todo = can.has("enquiries") ? await attention(b.id) : { due: [], stale: [] }, now = new Date();
  const { msg, p } = await searchParams;
  // SOC-04: a connected account whose access stopped working is flagged at the top until it is reconnected
  const dead = can.has("staff") ? await db.socialAccount.findMany({ where: { businessId: b.id, status: "expired" }, select: { name: true } }) : [];
  const period: Period = p && p in PERIODS ? (p as Period) : "30d";
  // DASH-11: the user's other businesses (same list as My businesses, so admins don't get every listing)
  const mine = await db.business.findMany({ where: { OR: [{ ownerId: user.id }, { staff: { some: { userId: user.id } } }] }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  return (
    <main className="shell max-w-5xl space-y-12 py-10">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/dashboard" className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-ink"><ArrowLeft size={14} />My businesses</Link>
          {mine.length > 1 && (
            <details className="relative [&[open]>summary_svg]:rotate-180">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-full border border-gray-300 bg-white px-3 py-1.5 text-sm hover:border-gray-400 [&::-webkit-details-marker]:hidden">Switch business<CaretDown size={12} className="text-gray-500 transition-transform" /></summary>
              <div className="panel absolute right-0 z-10 mt-2 max-h-80 w-64 overflow-y-auto p-1.5 text-sm">
                {mine.map((m) => <Link key={m.id} href={`/dashboard/${m.id}`} aria-current={m.id === b.id ? "page" : undefined} className={`block truncate rounded-xl px-3 py-2 hover:bg-gray-100 ${m.id === b.id ? "font-semibold text-pine-800" : ""}`}>{m.name}</Link>)}
              </div>
            </details>
          )}
        </div>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold tracking-tighter md:text-4xl">{b.name}</h1>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <StatusPill status={b.status} />
              <span className="rounded-full bg-gray-100 px-2.5 py-0.5 capitalize">{b.plan} plan{b.planExpiresAt && <span className="text-gray-500"> · until {b.planExpiresAt.toLocaleDateString("en-IN")}</span>}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {b.status === "approved" && <Link href={`/business/${b.slug}`} className="btn-ghost h-10"><ArrowSquareOut size={16} />Public page</Link>}
            <Link href="/help" className="btn-ghost h-10"><Question size={16} />Help</Link>
            {can.has("staff") && <Link href={`/dashboard/${b.id}/billing`} className="btn-primary h-10"><CreditCard size={16} />Plan & billing</Link>}
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-gray-200 text-sm">
          <a href="#analytics" className="-mb-px border-b-2 border-transparent px-3 py-2.5 whitespace-nowrap text-gray-600 hover:border-gray-400 hover:text-ink">Performance</a>
          {can.has("staff") && <a href="#campaigns" className="-mb-px border-b-2 border-transparent px-3 py-2.5 whitespace-nowrap text-gray-600 hover:border-gray-400 hover:text-ink">Campaigns</a>}
          {([["enquiries", "#leads", `Leads (${enquiries.length})`], ["photos", "#photos", "Photos"], ["photos", "#videos", "Videos"], ["staff", "#details", "Details"], ["staff", "#verification", "Verification"], ["staff", "#social", "Social"], ["staff", "#staff", "Staff"]] as const).filter(([p]) => can.has(p)).map(([, h, l]) => (
            <a key={h} href={h} className="-mb-px border-b-2 border-transparent px-3 py-2.5 whitespace-nowrap text-gray-600 hover:border-gray-400 hover:text-ink">{l}</a>
          ))}
          {can.has("reviews") && <a href={`/business/${b.slug}#reviews`} className="-mb-px border-b-2 border-transparent px-3 py-2.5 whitespace-nowrap text-gray-600 hover:border-gray-400 hover:text-ink">Reply to reviews</a>}
        </nav>
      </div>
      {msg && <p className="notice">{msg}</p>}
      {dead.length > 0 && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{dead.map((d) => d.name).join(", ")} stopped working. <a href="#social" className="font-medium underline">Reconnect</a> to keep posting from YatraKhoj.</p>}
      <Analytics b={b} period={period} advanced={b.plan === "premium" || user.isAdmin} />
      {can.has("staff") && <Campaigns b={b} period={period} isAdmin={user.isAdmin} />}
      {can.has("enquiries") && (
        <section id="leads" className="scroll-mt-24 space-y-4">
          <div className="flex items-end justify-between"><h2 className="text-xl font-semibold tracking-tight">Lead inbox</h2>
            <span className="font-mono text-xs text-gray-500">{enquiries.filter((e) => e.status === "new").length} new</span></div>
          {/* ENQ-12/15: follow-ups due today or overdue, and leads still New after 48 hours */}
          {(todo.due.length > 0 || todo.stale.length > 0) && (
            <div className="space-y-2 rounded-[1.25rem] border border-amber-200 bg-amber-50 p-4 text-sm">
              <p className="font-medium">Needs attention today</p>
              <ul className="space-y-1">
                {todo.due.map((e) => <li key={`d${e.id}`}><a href={`#lead-${e.id}`} className="underline">{e.name}</a> · <span className={e.followUpAt! < now ? "font-medium text-red-700" : ""}>{e.followUpAt! < now ? "follow-up overdue" : "follow up"} {fmtIst(e.followUpAt!)}</span>{e.note && <span className="text-gray-600">: {e.note.slice(0, 80)}</span>}</li>)}
                {todo.stale.filter((e) => !todo.due.some((d) => d.id === e.id)).map((e) => <li key={`s${e.id}`}><a href={`#lead-${e.id}`} className="underline">{e.name}</a> · still New since {fmtIst(e.createdAt)}. Reply on WhatsApp and update the status.</li>)}
              </ul>
            </div>
          )}
          {enquiries.length ? (
            <div className="divide-y divide-gray-200 overflow-hidden rounded-[1.5rem] border border-gray-200/80 bg-white">
              {enquiries.map((e) => (
                <div key={e.id} id={`lead-${e.id}`} className="grid scroll-mt-24 gap-3 p-5 md:grid-cols-[1fr_auto] md:items-center">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      {e.status === "new" && <span className="breathe size-2 rounded-full bg-pine-600" aria-label="New" />}
                      <b className="font-medium">{e.name}</b>
                      <a href={`https://wa.me/91${e.mobile}`} target="_blank" rel="noopener" className="font-mono text-sm text-pine-700 hover:underline">{e.mobile}</a>
                      <span className="font-mono text-xs text-gray-400">{e.ref} · {e.createdAt.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    <p className="truncate text-sm text-gray-600">{Object.entries(JSON.parse(e.details)).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(" · ") || "No trip details given"}</p>
                    <details className="text-sm">
                      <summary className="cursor-pointer text-xs text-gray-500 hover:text-ink">{e.note || e.followUpAt ? <>{e.followUpAt && <span className={e.followUpAt < now ? "font-medium text-red-700" : ""}>Follow up {fmtIst(e.followUpAt)}</span>}{e.note && <span>{e.followUpAt && " · "}{e.note.slice(0, 60)}</span>}</> : "Add a note or follow-up"}</summary>
                      <form action={saveNote} className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto]"><input type="hidden" name="id" value={e.id} /><input type="hidden" name="bid" value={b.id} />
                        <textarea name="note" rows={2} maxLength={1000} defaultValue={e.note} aria-label="Note" placeholder="Only your team sees this" className="input h-auto py-2 sm:col-span-2" />
                        <input name="at" type="datetime-local" aria-label="Follow-up date and time (IST)" defaultValue={e.followUpAt ? istLocal(e.followUpAt) : ""} className="input h-9" />
                        <button className="btn-ghost h-9 px-4">Save</button>
                      </form>
                      {e.followUpAt && <form action={saveNote} className="mt-2"><input type="hidden" name="id" value={e.id} /><input type="hidden" name="bid" value={b.id} /><input type="hidden" name="clear" value="1" />
                        <button className="btn-ghost h-9 px-4">Follow-up done</button></form>}
                    </details>
                  </div>
                  <form action={setStatus} className="flex gap-2"><input type="hidden" name="id" value={e.id} /><input type="hidden" name="bid" value={b.id} />
                    <label htmlFor={`st-${e.id}`} className="sr-only">Status</label>
                    <select id={`st-${e.id}`} name="status" defaultValue={e.status} className="h-9 px-2 text-sm capitalize">{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
                    <button className="btn-ghost h-9 px-4">Update</button></form>
                </div>
              ))}
            </div>
          ) : <p className="rounded-[1.5rem] border border-dashed border-gray-300 px-6 py-10 text-center text-sm text-gray-500">No enquiries yet. When a traveller taps “Enquire on WhatsApp” on your page, it shows up here so you can track it.</p>}
        </section>
      )}
      {can.has("photos") && <Photos id={b.id} />}
      {can.has("photos") && <Videos id={b.id} />}
      {can.has("staff") && <Verification b={b} />}
      {can.has("staff") && <Social b={b} />}
      {can.has("staff") && <Details b={b} />}
      {can.has("staff") && <Units b={b} />}
      {can.has("staff") && <Locality b={b} />}
      {can.has("staff") && <Staff id={b.id} />}
    </main>
  );
}
