import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Phone, WhatsappLogo } from "@phosphor-icons/react/dist/ssr";
import { requireSales } from "@/lib/admin";
import { fmtIst, istLocal, mine, OFFLINE, SOURCES, STAGE_LABEL, STAGES, type Stage } from "@/lib/crm";
import { db } from "@/lib/db";
import { rupees } from "@/lib/payments";
import { convert, logActivity, moveStageForm, reassign, recordOffline, setFollowUp, updateProspect } from "../../actions";
export const dynamic = "force-dynamic";

const SITE = process.env.SITE_URL ?? "http://localhost:3000";
const KIND: Record<string, string> = { call: "Call", demo: "Demo", note: "Note", stage: "Stage", followup: "Follow-up", created: "Created", convert: "Listing", assign: "Assigned" };

export default async function ProspectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  const u = await requireSales(), id = Number((await params).id), { msg } = await searchParams;
  const p = await db.prospect.findFirst({
    where: { id, ...mine(u) },
    include: { destination: true, category: true, assignedTo: true, activities: { orderBy: { createdAt: "desc" }, include: { user: { select: { name: true, mobile: true } } } },
      business: { include: { owner: { select: { mobile: true } }, payments: { orderBy: { createdAt: "desc" }, take: 5 } } } },
  });
  if (!p) notFound(); // same answer for "not yours" and "doesn't exist"
  const [plans, execs] = await Promise.all([db.plan.findMany({ where: { pricePaise: { gt: 0 } }, orderBy: { sort: "asc" } }), u.isAdmin ? db.user.findMany({ where: { isSales: true } }) : []]);
  const b = p.business, claim = b?.claimToken && `${SITE}/claim/${b.claimToken}`;
  // CRM-06: the owner pays online from their billing page once they've claimed the listing; before that the claim link comes first
  const payLink = b && !b.claimToken ? `${SITE}/dashboard/${b.id}/billing` : null;
  const wa = (text: string) => `https://wa.me/91${p.mobile}?text=${encodeURIComponent(text)}`;
  const box = "space-y-3 rounded-[1.25rem] border border-gray-200/80 bg-white p-5", h = "text-sm font-semibold";

  return (
    <main className="space-y-6">
      <div className="space-y-3">
        <Link href="/sales" className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-ink"><ArrowLeft size={14} />Pipeline</Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.035em]">{p.name}</h1>
            <p className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
              <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-ink">{STAGE_LABEL[p.stage as Stage]}</span>
              {p.category.name} · {p.destination.name} · {p.contact} · source {p.source} · {p.assignedTo ? `with ${p.assignedTo.name ?? p.assignedTo.mobile}` : "unassigned"}
            </p>
            {p.stage === "lost" && p.lostReason && <p className="text-sm text-red-700">Lost: {p.lostReason}</p>}
          </div>
          <div className="flex gap-2">
            <a href={`tel:+91${p.mobile}`} className="btn-primary h-10"><Phone size={16} />Call {p.mobile}</a>
            <a href={wa(`Namaste ${p.contact}, this is ${u.name ?? "the YatraKhoj team"} from YatraKhoj.`)} target="_blank" rel="noopener" className="btn-ghost h-10"><WhatsappLogo size={16} />WhatsApp</a>
          </div>
        </div>
      </div>
      {msg && <p className="notice">{msg}</p>}

      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-5">
          <section className={box}><h2 className={h}>Log a call, demo or note</h2>
            <form action={logActivity} className="space-y-2"><input type="hidden" name="id" value={p.id} />
              <div className="flex gap-2">{["call", "demo", "note"].map((k, i) => (
                <label key={k} className="chip cursor-pointer has-checked:bg-ink has-checked:text-white"><input type="radio" name="kind" value={k} defaultChecked={!i} className="sr-only" />{KIND[k]}</label>))}</div>
              <textarea name="text" required rows={3} maxLength={1000} aria-label="What happened" placeholder="What was said, what they need, objections…" className="input h-auto w-full py-2" />
              <button className="btn-primary h-10">Save to timeline</button>
            </form>
          </section>
          <section className={box}><h2 className={h}>Timeline</h2>
            <ol className="space-y-3 text-sm">
              {p.activities.map((a) => (
                <li key={a.id} className="grid grid-cols-[5.5rem_1fr] gap-3 border-l-2 border-gray-200 pl-3">
                  <span className="text-xs font-medium text-gray-500">{KIND[a.kind] ?? a.kind}</span>
                  <div><p className="whitespace-pre-line">{a.text}</p><p className="text-xs text-gray-500">{fmtIst(a.createdAt)} · {a.user.name ?? a.user.mobile}</p></div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="space-y-5">
          {p.stage !== "paid" && (
            <section className={box}><h2 className={h}>Stage</h2>
              <form action={moveStageForm} className="space-y-2"><input type="hidden" name="id" value={p.id} />
                <select name="stage" defaultValue={p.stage} aria-label="Stage" className="input">{STAGES.filter(([k]) => k !== "paid").map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                <input name="reason" maxLength={200} placeholder="Reason, if lost" aria-label="Lost reason" className="input" />
                <button className="btn-ghost h-9 w-full">Move</button>
              </form>
            </section>
          )}
          <section className={box}><h2 className={h}>Next follow-up</h2>
            {p.followUpAt && <p className="text-sm">{fmtIst(p.followUpAt)}{p.followUpNote && <span className="text-gray-600">: {p.followUpNote}</span>}</p>}
            <form action={setFollowUp} className="space-y-2"><input type="hidden" name="id" value={p.id} />
              <input name="at" type="datetime-local" aria-label="Follow-up date and time (IST)" defaultValue={p.followUpAt ? istLocal(p.followUpAt) : ""} className="input" />
              <input name="note" maxLength={200} placeholder="What to do, e.g. send price list" aria-label="Follow-up note" defaultValue={p.followUpNote ?? ""} className="input" />
              <button className="btn-ghost h-9 w-full">Set</button>
            </form>
            {/* own form: a clicked button's name/value doesn't reach the action alongside the date input (see admin/Act.tsx) */}
            {p.followUpAt && <form action={setFollowUp}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="clear" value="1" /><button className="btn-ghost h-9 w-full">Done</button></form>}
          </section>

          <section className={box}><h2 className={h}>Listing and payment</h2>
            {!b ? (
              <form action={convert} className="space-y-2"><input type="hidden" name="id" value={p.id} />
                <p className="text-sm text-gray-600">Ready to list? This creates their listing for approval and gives you a claim link for the owner.</p>
                <button className="btn-primary h-10 w-full">Convert to listing</button></form>
            ) : (
              <div className="space-y-3 text-sm">
                <p><Link href={`/business/${b.slug}`} className="font-medium hover:underline">{b.name}</Link> · {b.status} · <span className="capitalize">{b.plan}</span> plan
                  {b.planExpiresAt && <> · renews {b.planExpiresAt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</>}</p>
                {b.payments.map((x) => <p key={x.id} className="text-xs text-gray-600">{x.createdAt.toLocaleDateString("en-IN")} · {x.plan} · {rupees(x.totalPaise)} {x.method} · <b>{x.status.replace("_", " ")}</b></p>)}
                {claim && <p className="break-all text-xs text-gray-600">Claim link: <code>{claim}</code> · <a href={wa(`Namaste ${p.contact}, ${b.name} is listed on YatraKhoj. Sign in with this number to take control of it: ${claim}`)} target="_blank" rel="noopener" className="text-pine-700 underline">Send on WhatsApp</a></p>}
                {payLink && <p className="break-all text-xs text-gray-600">Pay online: <code>{payLink}</code> · <a href={wa(`Namaste ${p.contact}, you can choose and pay for your YatraKhoj plan here: ${payLink}`)} target="_blank" rel="noopener" className="text-pine-700 underline">Send on WhatsApp</a></p>}
                <details><summary className="cursor-pointer font-medium">Record an offline payment</summary>
                  <form action={recordOffline} className="mt-2 grid gap-2"><input type="hidden" name="businessId" value={b.id} /><input type="hidden" name="back" value={`/sales/p/${p.id}`} />
                    <select name="plan" required aria-label="Plan" defaultValue={p.planOffered ?? undefined} className="input">{plans.map((x) => <option key={x.key} value={x.key}>{x.name}, {rupees(x.pricePaise)} + GST</option>)}</select>
                    <select name="method" required aria-label="Method" className="input">{OFFLINE.map((m) => <option key={m} value={m}>{m === "upi" ? "UPI" : m === "bank" ? "Bank transfer" : "Cash"}</option>)}</select>
                    <input name="reference" required maxLength={100} placeholder="UTR / receipt number" aria-label="Reference" className="input" />
                    <input name="gstin" maxLength={15} placeholder="Customer GSTIN (optional)" aria-label="GSTIN" className="input uppercase" />
                    <label className="text-xs text-gray-600">Proof photo (optional) <input name="proof" type="file" accept="image/jpeg,image/png,image/webp" /></label>
                    <button className="btn-primary h-10">Record payment</button>
                  </form></details>
              </div>
            )}
          </section>

          <section className={box}><h2 className={h}>Details</h2>
            <form action={updateProspect} className="grid gap-2"><input type="hidden" name="id" value={p.id} />
              <label className="label">Contact person<input name="contact" defaultValue={p.contact} maxLength={80} className="input" /></label>
              <label className="label">Mobile<input name="mobile" defaultValue={p.mobile} inputMode="numeric" className="input font-mono" /></label>
              <label className="label">Source<select name="source" defaultValue={p.source} className="input capitalize">{SOURCES.map((x) => <option key={x}>{x}</option>)}</select></label>
              <label className="label">Package offered<select name="planOffered" defaultValue={p.planOffered ?? ""} className="input"><option value="">Not yet</option>{plans.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select></label>
              <label className="label">Notes<textarea name="notes" defaultValue={p.notes} rows={3} maxLength={2000} className="input h-auto py-2" /></label>
              <button className="btn-ghost h-9">Save details</button>
            </form>
            {u.isAdmin && (
              <form action={reassign} className="flex gap-2 border-t border-gray-200 pt-3"><input type="hidden" name="id" value={p.id} />
                <select name="to" aria-label="Reassign to" defaultValue={p.assignedToId ?? ""} className="input h-9 flex-1">{execs.map((e) => <option key={e.id} value={e.id}>{e.name ?? e.mobile}</option>)}</select>
                <button className="btn-ghost h-9 px-4">Reassign</button></form>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
