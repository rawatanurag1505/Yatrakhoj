import Link from "next/link";
import StatusPill from "@/components/StatusPill";
import SupportThread from "@/components/SupportThread";
import { requireUser } from "@/lib/session";
import { myListings, myRequests, statusOf, TOPICS } from "@/lib/support";
import { reply, send } from "./actions";
export const dynamic = "force-dynamic";
export const metadata = { title: "Support", robots: { index: false } };

export default async function Support({ searchParams }: { searchParams: Promise<{ err?: string; sent?: string; open?: string; biz?: string }> }) {
  const user = await requireUser("/dashboard/support");
  const [sp, listings, requests] = await Promise.all([searchParams, myListings(user.id), myRequests(user.id)]);
  return (
    <main className="shell max-w-3xl space-y-8 py-8 lg:py-10">
      <div className="space-y-1 border-b border-gray-200 pb-5">
        <Link href="/dashboard" className="text-sm font-semibold text-pine-700 underline">My businesses</Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-pine-900">Support</h1>
        <p className="text-sm text-gray-600">Ask us anything about your listing or account. Our answer appears here and in your notifications. You can also <Link href="/help" className="font-semibold underline">read the short guides</Link>.</p>
      </div>
      {sp.sent && <p role="status" className="notice border-pine-200 bg-pine-50 text-pine-900">Sent. We will answer here.</p>}
      {sp.err && <p role="alert" className="notice border-red-200 bg-red-50 text-red-800">{sp.err}</p>}
      <form action={send} className="panel grid gap-4 p-6">
        <h2 className="text-lg font-bold text-pine-900">New request</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field"><label className="label" htmlFor="topic">Topic</label><select id="topic" name="topic" className="input">{TOPICS.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div className="field"><label className="label" htmlFor="biz">About which listing</label>
            <select id="biz" name="businessId" defaultValue={listings.some((b) => String(b.id) === sp.biz) ? sp.biz : "0"} className="input"><option value="0">Not about one listing</option>{listings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
        </div>
        <div className="field"><label className="label" htmlFor="subject">Subject</label><input id="subject" name="subject" required minLength={3} maxLength={120} className="input" /></div>
        <div className="field"><label className="label" htmlFor="message">What do you need help with?</label><textarea id="message" name="message" required minLength={10} maxLength={3000} rows={5} className="input" /></div>
        <button className="btn-primary w-fit">Send request</button>
      </form>
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-pine-900">Your requests</h2>
        {!requests.length && <p className="text-sm text-gray-500">Nothing yet.</p>}
        {requests.map((m) => (
          <details key={m.id} id={`r${m.id}`} open={sp.open === String(m.id)} className="scroll-mt-24 rounded-2xl border border-gray-200 bg-white px-5 py-4">
            <summary className="flex cursor-pointer flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 font-semibold break-words text-pine-900">{m.subject}<span className="block text-xs font-normal text-gray-500">#{m.id} · {m.reason}{m.businessId ? ` · ${listings.find((b) => b.id === m.businessId)?.name ?? "removed listing"}` : ""}</span></span>
              <StatusPill status={statusOf(m)} />
            </summary>
            <div className="mt-4 space-y-3">
              <SupportThread m={m} you="owner" />
              <form action={reply} className="space-y-2"><input type="hidden" name="id" value={m.id} />
                <label className="label" htmlFor={`b${m.id}`}>{statusOf(m) === "closed" ? "Reply to reopen it" : "Add a reply"}</label>
                <textarea id={`b${m.id}`} name="body" required maxLength={3000} rows={3} className="input" />
                <button className="btn-ghost h-9 px-4">Send reply</button>
              </form>
            </div>
          </details>
        ))}
      </section>
    </main>
  );
}
