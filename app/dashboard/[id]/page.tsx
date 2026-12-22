import { DownloadSimple } from "@phosphor-icons/react/dist/ssr";
import ConfirmNumber from "./ConfirmNumber";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowSquareOut } from "@phosphor-icons/react/dist/ssr";
import StatusPill from "@/components/StatusPill";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { currentUser, ownBusinesses, permsFor, requireUser } from "@/lib/session";
import { PERIODS, type Period } from "@/lib/analytics";
import { fmtIst, istInput, istLocal } from "@/lib/crm";
import { attention, leadWhere, type LeadFilter, LEAD_STATUSES, updateLead } from "@/lib/leads";
import Analytics from "./Analytics";
import Campaigns from "./Campaigns";
import Photos from "./Photos";
import Videos from "./Videos";
import Social from "./Social";
import Locality from "./Locality";
import { completeness } from "@/lib/completeness";
import Basics from "./Basics";
import { owned } from "./Social";
import Details from "./Details";
import Units from "./Units";
import Verification from "./Verification";
import Staff from "./Staff";
import { tellAdmins } from "@/lib/settings";
export const dynamic = "force-dynamic";
async function setStatus(fd: FormData) {
  "use server";
  const user = await currentUser();
  if (!user) return;
  await updateLead(user, Number(fd.get("id")), { status: String(fd.get("status")) });
  revalidatePath(`/dashboard/${fd.get("bid")}`);
}
// ENQ-12: private notes and a follow-up date per lead; Done clears the date. Same permission scope as setStatus.
async function saveNote(fd: FormData) {
  "use server";
  const user = await currentUser();
  if (!user) return;
  // Done is its own form (a clicked button's name/value doesn't reach server actions here, see admin/Act.tsx): it clears only the date
  await updateLead(user, Number(fd.get("id")), fd.get("clear") ? { followUpAt: null } : { note: String(fd.get("note") ?? ""), followUpAt: istInput(String(fd.get("at") ?? "")) });
  revalidatePath(`/dashboard/${fd.get("bid")}`);
}
// the owner has made the changes an admin asked for
async function resubmit(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid"));
  if ((await owned(bid)) && (await db.business.updateMany({ where: { id: bid, status: { in: ["changes", "rejected"] } }, data: { status: "pending", reviewNote: null, submittedAt: new Date(), reviewStartedAt: null } })).count)
    await tellAdmins("listing", `A listing was sent back for approval: ${(await db.business.findUniqueOrThrow({ where: { id: bid }, select: { name: true } })).name}`, "/admin/approvals");
  redirect(`/dashboard/${bid}?msg=${encodeURIComponent("Sent back to our team.")}`);
}

export default async function Dashboard({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; p?: string; s?: string; af?: string; at?: string } & LeadFilter> }) {
  const id = Number((await params).id);
  const user = await requireUser(`/dashboard/${id}`);
  const b = await db.business.findFirst({ where: { id, ...ownBusinesses(user, "any") }, include: { destination: { select: { name: true, places: true, lat: true, lng: true } }, category: true, alsoIn: { select: { id: true } } } });
  if (!b) notFound(); // same response for "not yours" and "doesn't exist"
  const can = await permsFor(user, b);
  // traveller contact details are only loaded for people allowed to see leads
  const enquiries = can.has("enquiries") ? await db.enquiry.findMany({ where: { businessId: b.id }, orderBy: { createdAt: "desc" } }) : [];
  const sp = await searchParams, { msg, p } = sp;
  // ENQ-07: what the filters select
  const shown = can.has("enquiries") ? await db.enquiry.findMany({ where: leadWhere(b.id, sp), orderBy: { createdAt: "desc" } }) : [];
  const sources = [...new Set(enquiries.map((e) => e.source))];
  const filtered = new URLSearchParams(Object.entries(sp).filter(([k, v]) => ["status", "source", "from", "to", "q"].includes(k) && v) as [string, string][]).toString();
  const todo = can.has("enquiries") ? await attention(b.id) : { due: [], stale: [] }, now = new Date();
  // SOC-04: a connected account whose access stopped working is flagged at the top until it is reconnected
  const dead = can.has("staff") ? await db.socialAccount.findMany({ where: { businessId: b.id, status: "expired" }, select: { name: true } }) : [];
  const period: Period = p && p in PERIODS ? (p as Period) : "30d";
  // the screen: home (default), leads, media or profile; the layout's sidebar links to each
  const screen = sp.s ?? "home", at = (n: string) => screen === n;
  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl">{{ home: "Home", leads: "Leads & enquiries", media: "Photos & videos", profile: "Business profile" }[screen as "home"] ?? "Home"}</h1>
          <div className="flex flex-wrap items-center gap-2 text-sm"><StatusPill status={b.status === "pending" && b.reviewStartedAt ? "under_review" : b.status} /></div>
        </div>
        {b.status === "approved" && <Link href={`/business/${b.slug}`} className="btn-ghost h-10"><ArrowSquareOut size={16} />Public page</Link>}
      </div>
      {msg && <p className="notice">{msg}</p>}
      {(b.status === "changes" || b.status === "rejected") && can.has("staff") && (
        <form action={resubmit} className="space-y-2 rounded-xl border border-orange-500/40 bg-orange-50 p-4 text-sm"><input type="hidden" name="bid" value={b.id} />
          <p role="alert"><b>{b.status === "rejected" ? "Our team didn't approve this listing:" : "Our team asked for changes:"}</b> {b.reviewNote ?? "no reason recorded"}</p><p className="text-gray-600">Update your listing, then send it back.</p>
          <button className="btn-primary h-10 px-4">Send back for approval</button></form>)}
      {dead.length > 0 && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{dead.map((d) => d.name).join(", ")} stopped working. <a href="?s=profile#social" className="font-medium underline">Reconnect</a> to keep posting from YatraKhoj.</p>}
      {at("home") && can.has("staff") && await (async () => {
        const c = completeness({ ...b, photos: await db.photo.count({ where: { businessId: b.id } }) });
        return c.todo.length > 0 && (
          <section aria-label="Profile completeness" className="space-y-3 rounded-[1.25rem] border border-gray-200/80 bg-white p-5">
            <div className="flex items-baseline justify-between"><h2 className="text-lg font-semibold">Your profile is {c.percent}% complete</h2></div>
            <progress value={c.percent} max={100} className="h-2 w-full accent-[var(--color-green-600)]">{c.percent}%</progress>
            <ul className="space-y-1 text-sm">{c.todo.slice(0, 3).map((t) => <li key={t.label}><a href={t.href} className="font-bold text-pine-800 hover:underline">{t.label} →</a></li>)}</ul>
          </section>);
      })()}
      {at("home") && <Analytics b={b} period={period} from={sp.af} to={sp.at} advanced={b.plan === "premium" || user.isAdmin} />}
      {at("home") && can.has("staff") && <Campaigns b={b} period={period} isAdmin={user.isAdmin} />}
      {at("leads") && can.has("enquiries") && (
        <section id="leads" className="scroll-mt-24 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold tracking-tight">Lead inbox</h2>
            <span className="flex items-center gap-3"><span className="font-mono text-xs text-gray-500">{enquiries.filter((e) => e.status === "new").length} new</span>
              {!!enquiries.length && <a href={`/dashboard/${b.id}/leads.csv${filtered && `?${filtered}`}`} className="btn-ghost h-10 px-4"><DownloadSimple size={16} />Export CSV</a>}</span></div>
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
          {!!enquiries.length && (
            <form className="flex flex-wrap items-end gap-2 text-sm">
              <input type="hidden" name="s" value="leads" />
              <input name="q" defaultValue={sp.q} placeholder="Name or mobile" aria-label="Search by name or mobile" className="input h-9 w-44" />
              <select name="status" defaultValue={sp.status ?? ""} aria-label="Status" className="h-9 px-2 capitalize"><option value="">All statuses</option>{LEAD_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
              <select name="source" defaultValue={sp.source ?? ""} aria-label="Source" className="h-9 px-2"><option value="">All sources</option>{sources.map((s) => <option key={s}>{s}</option>)}</select>
              <label className="text-gray-600">From <input type="date" name="from" defaultValue={sp.from} className="input h-9 w-auto" /></label>
              <label className="text-gray-600">To <input type="date" name="to" defaultValue={sp.to} className="input h-9 w-auto" /></label>
              <button className="btn-ghost h-9 px-4">Filter</button>
              {filtered && <a href={`/dashboard/${b.id}?s=leads`} className="underline">Clear</a>}
            </form>
          )}
          {!!enquiries.length && !shown.length && <p className="text-sm text-gray-500">No enquiries match these filters.</p>}
          {shown.length ? (
            <div className="divide-y divide-gray-200 overflow-hidden rounded-[1.5rem] border border-gray-200/80 bg-white">
              {shown.map((e) => (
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
                    <select id={`st-${e.id}`} name="status" defaultValue={e.status} className="h-9 px-2 text-sm capitalize">{LEAD_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
                    <button className="btn-ghost h-9 px-4">Update</button></form>
                </div>
              ))}
            </div>
          ) : !enquiries.length && <p className="rounded-[1.5rem] border border-dashed border-gray-300 px-6 py-10 text-center text-sm text-gray-500">No enquiries yet. When a traveller taps “Enquire on WhatsApp” on your page, it shows up here so you can track it.</p>}
        </section>
      )}
      {at("media") && can.has("photos") && <Photos id={b.id} />}
      {at("media") && can.has("photos") && <Videos id={b.id} />}
      {at("profile") && can.has("staff") && <Basics b={b} />}
      {(at("profile") || at("home")) && can.has("staff") && <ConfirmNumber b={b} />}
      {at("profile") && can.has("staff") && <Details b={b} dests={await db.destination.findMany({ where: { published: true, id: { not: b.destinationId } }, select: { id: true, name: true }, orderBy: { name: "asc" } })} />}
      {at("profile") && can.has("staff") && <Units b={b} />}
      {at("profile") && can.has("staff") && <Locality b={b} />}
      {at("profile") && can.has("staff") && <Staff id={b.id} />}
      {at("profile") && can.has("staff") && <Verification b={b} />}
      {at("profile") && can.has("staff") && <Social b={b} />}
    </div>
  );
}
