"use client";
import { useState } from "react";
import { confirmAutoRenew, disableAutoRenew, enableAutoRenew } from "./actions";

const loadCheckout = () => new Promise<void>((ok, fail) => {
  if (window.Razorpay) return ok();
  document.body.appendChild(Object.assign(document.createElement("script"), { src: "https://checkout.razorpay.com/v1/checkout.js", onload: () => ok(), onerror: () => fail(new Error("Couldn't load Razorpay")) }));
});

// PAY-15: opt-in. Razorpay's checkout takes the card / UPI AutoPay authorisation; the first charge is on the expiry date.
export default function AutoRenew({ businessId, on, halted }: { businessId: number; on: boolean; halted: boolean }) {
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const done = (m: string) => { location.href = `?msg=${encodeURIComponent(m)}`; };
  async function enable() {
    setBusy(true); setMsg("");
    const o = await enableAutoRenew(businessId);
    if ("error" in o) { setBusy(false); return setMsg(o.error ?? ""); }
    try { await loadCheckout(); } catch (e) { setBusy(false); return setMsg((e as Error).message); }
    new window.Razorpay!({
      key: o.keyId, subscription_id: o.subscriptionId, name: "YatraKhoj", description: `Auto-renewal for ${o.name}`, prefill: { contact: `+91${o.mobile}` }, theme: { color: "#15803d" },
      handler: async (r: { razorpay_payment_id: string; razorpay_subscription_id: string; razorpay_signature: string }) => {
        const c = await confirmAutoRenew(r.razorpay_subscription_id, r.razorpay_payment_id, r.razorpay_signature);
        done("error" in c ? c.error! : "Auto-renewal is on. Your plan renews on its end date.");
      },
      modal: { ondismiss: () => setBusy(false) },
    }).open();
  }
  async function disable() {
    setBusy(true);
    const c = await disableAutoRenew(businessId);
    if ("error" in c) { setBusy(false); return setMsg(c.error ?? ""); }
    done("Auto-renewal is off.");
  }
  return (
    <div className="space-y-2 text-sm">
      {on ? <p>Auto-renewal is <b>on</b>. Your plan renews on its end date at the then-current price, with GST. Razorpay sends you a reminder before each charge.</p>
        : <p>{halted ? "Your last automatic renewal didn't go through, so auto-renewal is off. " : ""}Turn it on and your plan renews on its end date, with a reminder before each charge. You can switch it off any time.</p>}
      <button onClick={on ? disable : enable} disabled={busy} className={`${on ? "btn border border-gray-300 bg-white" : "btn-primary"} h-10 px-4`}>{busy ? "Please wait…" : on ? "Turn off auto-renewal" : "Turn on auto-renewal"}</button>
      {msg && <p role="alert" className="text-xs text-red-600">{msg}</p>}
    </div>
  );
}
