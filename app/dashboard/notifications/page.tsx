import { db } from "@/lib/db";
import { pushReady } from "@/lib/push";
import { requireUser } from "@/lib/session";
import { savePrefs } from "./actions";
import PushToggle from "./PushToggle";
export const dynamic = "force-dynamic";
export const metadata = { title: "Notifications", robots: { index: false, follow: false } };

const ROWS: [string, string, string][] = [
  ["whatsapp:alerts", "WhatsApp: my business alerts", "New enquiries and plan renewal reminders."],
  ["whatsapp:marketing", "WhatsApp: offers and updates", "At most one a week, never between 9 pm and 8 am. Untick to stop."],
  ["push:alerts", "Push: my business alerts", "New enquiries and plan renewal reminders."],
  ["push:marketing", "Push: offers and updates", "At most one a week, never between 9 pm and 8 am."],
];

export default async function Notifications() {
  const u = await requireUser("/dashboard/notifications");
  const on = new Set((await db.optIn.findMany({ where: { mobile: u.mobile } })).map((o) => `${o.channel}:${o.purpose}`));
  return (
    <main className="shell max-w-2xl space-y-8 py-10">
      <div className="space-y-2"><p className="eyebrow">Dashboard</p><h1 className="text-3xl font-semibold tracking-tighter">Notifications</h1></div>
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
      {pushReady() && <PushToggle publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!} />}
    </main>
  );
}
