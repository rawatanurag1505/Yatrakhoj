import { db } from "@/lib/db";
import { pushReady } from "@/lib/push";
import { requireUser } from "@/lib/session";
import { savePrefs, saveEmail } from "./actions";
import PushToggle from "./PushToggle";
export const dynamic = "force-dynamic";
export const metadata = { title: "Notifications", robots: { index: false, follow: false } };

const ROWS: [string, string, string][] = [
  ["whatsapp:alerts", "WhatsApp: my business alerts", "New enquiries and plan renewal reminders."],
  ["whatsapp:marketing", "WhatsApp: offers and updates", "At most one a week, never between 9 pm and 8 am. Untick to stop."],
  ["push:alerts", "Push: my business alerts", "New enquiries and plan renewal reminders."],
  ["push:marketing", "Push: offers and updates", "At most one a week, never between 9 pm and 8 am."],
];

export default async function Notifications({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const u = await requireUser("/dashboard/notifications"), { msg } = await searchParams;
  const on = new Set((await db.optIn.findMany({ where: { mobile: u.mobile } })).map((o) => `${o.channel}:${o.purpose}`));
  return (
    <main className="shell max-w-2xl space-y-8 py-10">
      <div className="space-y-2"><p className="eyebrow">Dashboard</p><h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.035em]">Notifications</h1></div>
      {msg && <p role="status" className="notice">{msg}</p>}
      <form action={savePrefs} className="panel space-y-4 p-6">
        <p className="text-sm text-gray-600">Messages go to <b className="font-mono">{u.mobile}</b>. Login codes and payment receipts are not affected by these choices.</p>
        {ROWS.filter(([k]) => k.startsWith("whatsapp") || pushReady()).map(([k, label, hint]) => (
          <label key={k} className="flex items-start gap-3">
            <input type="checkbox" name={k} defaultChecked={on.has(k)} className="mt-1 size-4" />
            <span><span className="block font-medium">{label}</span><span className="hint">{hint}</span></span>
          </label>
        ))}
        <button className="btn-primary h-10">Save</button>
      </form>
      {/* ANL-07 */}
      <form action={saveEmail} className="panel space-y-4 p-6">
        <div className="field"><label htmlFor="email" className="label">Email for alerts, invoices and your weekly summary</label>
          <input id="email" name="email" type="email" maxLength={120} defaultValue={u.email ?? ""} className="input" />
          <p className="hint">{u.email ? (u.emailVerifiedAt ? "Confirmed." : "Not confirmed yet: open the link we emailed you.") : "We email a confirmation link first."}</p></div>
        <label className="flex items-start gap-3"><input type="checkbox" name="summary" defaultChecked={on.has("email:summary")} className="mt-1 size-4" />
          <span><span className="block font-medium">Weekly performance summary</span><span className="hint">Every Monday morning, for each Premium listing you own: views, clicks, enquiries and change on the week before.</span></span></label>
        <button className="btn-primary h-10">Save</button>
      </form>
      {pushReady() && <PushToggle publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!} />}
    </main>
  );
}
