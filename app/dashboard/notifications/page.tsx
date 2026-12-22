import AccountShell from "@/components/AccountShell";
import { db } from "@/lib/db";
import { pushReady } from "@/lib/push";
import { requireUser } from "@/lib/session";
import { savePrefs, saveEmail } from "./actions";
import PushToggle from "./PushToggle";
import { mailOn } from "@/lib/email";
export const dynamic = "force-dynamic";
export const metadata = { title: "Notifications", robots: { index: false, follow: false } };

const ROWS: [string, string, string][] = [
  ["whatsapp:alerts", "WhatsApp: my business alerts", "New enquiries and plan renewal reminders."],
  ["whatsapp:marketing", "WhatsApp: offers and updates", "At most one a week, never between 9 pm and 8 am. Untick to stop."],
  ["push:alerts", "Push: my business alerts", "New enquiries and plan renewal reminders."],
  ["push:marketing", "Push: offers and updates", "At most one a week, never between 9 pm and 8 am."],
];

const CARD = "rise space-y-4 rounded-2xl border border-gray-200 bg-white p-5 md:p-6";
const ROW = "flex cursor-pointer items-start gap-3 py-3.5", BOX = "mt-1 size-4 shrink-0 accent-pine-800";

export default async function Notifications({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const u = await requireUser("/dashboard/notifications"), { msg } = await searchParams;
  const on = new Set((await db.optIn.findMany({ where: { mobile: u.mobile } })).map((o) => `${o.channel}:${o.purpose}`));
  return (
    <AccountShell title="Notifications" intro={<>Messages go to <b className="font-mono">{u.mobile}</b>. Login codes and payment receipts are not affected by these choices.</>}>
      {msg && <p role="status" className="notice">{msg}</p>}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <form action={savePrefs} className={CARD}>
          <h2 className="text-lg font-semibold">What we may send you</h2>
          <div className="divide-y divide-gray-200 border-y border-gray-200">
            {ROWS.filter(([k]) => k.startsWith("whatsapp") || pushReady()).map(([k, label, hint]) => (
              <label key={k} className={ROW}>
                <input type="checkbox" name={k} defaultChecked={on.has(k)} className={BOX} />
                <span><span className="block font-medium">{label}</span><span className="hint">{hint}</span></span>
              </label>
            ))}
          </div>
          <button className="btn-primary h-10 px-6">Save</button>
        </form>
        {/* ANL-07 */}
        <form action={saveEmail} className={CARD} style={{ "--i": 1 } as React.CSSProperties}>
          <h2 className="text-lg font-semibold">Email</h2>
          <div className="field"><label htmlFor="email" className="label">Email for alerts, invoices and your weekly summary</label>
            <input id="email" name="email" type="email" maxLength={120} defaultValue={u.email ?? ""} className="input h-10" />
            <p className="hint">{u.emailVerifiedAt && u.email ? "Confirmed." : !mailOn() ? "Email isn't switched on yet, so nothing can be sent to it for now." : u.email ? "Not confirmed yet. You can send a new confirmation link from My account." : "We email a confirmation link first."}</p></div>
          <label className={`${ROW} border-y border-gray-200`}><input type="checkbox" name="summary" defaultChecked={on.has("email:summary")} className={BOX} />
            <span><span className="block font-medium">Weekly performance summary</span><span className="hint">Every Monday morning, for each Premium listing you own: views, clicks, enquiries and change on the week before.</span></span></label>
          <button className="btn-primary h-10 px-6">Save</button>
        </form>
      </div>
      {pushReady() && <PushToggle publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!} />}
    </AccountShell>
  );
}
