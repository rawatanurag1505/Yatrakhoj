import Link from "next/link";
import { revalidatePath } from "next/cache";
import { ChatCircleText, Star } from "@phosphor-icons/react/dist/ssr";
import AccountShell, { Empty } from "@/components/AccountShell";
import { myEnquiries, reviewPrompts, setOutcome } from "@/lib/leads";
import { currentUser, requireUser } from "@/lib/session";
export const dynamic = "force-dynamic";
export const metadata = { title: "My enquiries", robots: { index: false } };

// ENQ-13: the traveller says whether the trip was booked; scoped to their own mobile inside setOutcome
async function outcome(fd: FormData) {
  "use server";
  const u = await currentUser();
  if (!u?.mobileVerifiedAt) return;
  await setOutcome(u.mobile, Number(fd.get("id")), String(fd.get("outcome")));
  revalidatePath("/enquiries");
}

export default async function MyEnquiries() {
  const u = await requireUser("/enquiries");
  // enquiries are found by mobile number, so only a proven number may see them
  const proven = !!u.mobileVerifiedAt;
  const [list, prompts] = proven ? await Promise.all([myEnquiries(u.mobile), reviewPrompts(u)]) : [[], []];
  return (
    <AccountShell title="My enquiries" intro={<>Enquiries you sent on WhatsApp through YatraKhoj from <span className="font-mono">{u.mobile}</span>.</>}>
      {/* REV-14: a few days after an enquiry, ask how it went */}
      {prompts.length > 0 && (
        <section className="space-y-3"><h2 className="flex items-center gap-2 text-lg font-semibold"><Star size={20} />How was it?</h2>
          <ul className="space-y-2">{prompts.map((p) => (
            <li key={p.slug} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-pine-200 bg-pine-50 p-4 text-sm">
              <span>{p.booked ? `You booked with ${p.name}.` : `You asked ${p.name} about a trip.`} A short review helps the next traveller.</span>
              <Link href={`/business/${p.slug}#reviews`} className="btn-primary h-9 px-4">Write a review</Link>
            </li>))}</ul>
        </section>
      )}

      <section className="space-y-3">
        {list.length ? <ul className="divide-y divide-gray-200 rounded-2xl border border-gray-200 bg-white text-sm">{list.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 p-4 md:px-6">
            <div>{e.business.status === "approved" ? <Link href={`/business/${e.business.slug}`} className="font-medium hover:underline">{e.business.name}</Link> : <b className="font-medium">{e.business.name}</b>}
              <p className="text-xs text-gray-500">{e.business.destination.name} · {e.createdAt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })} · <span className="font-mono">{e.ref}</span></p></div>
            <div className="flex items-center gap-2"><span className="text-xs text-gray-500">Did you book?</span>
              {/* one form per answer: a clicked button's name/value doesn't reach server actions here (see admin/Act.tsx) */}
              {(["booked", "not_booked"] as const).map((o) => (
                <form key={o} action={outcome}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="outcome" value={o} />
                  <button aria-pressed={e.outcome === o} className={`chip h-8 ${e.outcome === o ? "bg-ink text-white" : ""}`}>{o === "booked" ? "Booked" : "Not booked"}</button></form>))}
            </div>
          </li>))}</ul>
          : !proven ? <p className="notice">To see your enquiries here, your number {u.mobile} has to be confirmed by an SMS code. Log in with a mobile code once codes are available. The businesses have already received your enquiries on WhatsApp.</p>
          : <Empty icon={ChatCircleText} title="No enquiries yet" text="Tap “Enquire on WhatsApp” on any listing and it shows up here." cta="Find places" />}
        {list.length > 0 && <p className="hint">Your answer is just for our records and helps us show which listings get real bookings. The business can&apos;t see it.</p>}
      </section>
    </AccountShell>
  );
}
