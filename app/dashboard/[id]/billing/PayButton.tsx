"use client";
import { useState } from "react";
import { confirmPayment, createOrder, markFailed } from "./actions";

type Rzp = { open(): void; on(ev: string, cb: (r: { error: { description: string } }) => void): void };
declare global { interface Window { Razorpay?: new (o: object) => Rzp } }

const loadCheckout = () => new Promise<void>((ok, fail) => {
  if (window.Razorpay) return ok();
  const s = Object.assign(document.createElement("script"), { src: "https://checkout.razorpay.com/v1/checkout.js", onload: () => ok(), onerror: () => fail(new Error("Couldn't load Razorpay")) });
  document.body.appendChild(s);
});

export default function PayButton({ businessId, plan, label, coupon = "" }: { businessId: number; plan: string; label: string; coupon?: string }) {
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  async function pay() {
    setBusy(true); setMsg("");
    const gstin = (document.getElementById("gstin") as HTMLInputElement | null)?.value ?? "";
    const o = await createOrder(businessId, plan, gstin, coupon);
    if ("error" in o) { setBusy(false); return setMsg(o.error ?? ""); }
    try { await loadCheckout(); } catch (e) { setBusy(false); return setMsg((e as Error).message); }
    const rzp = new window.Razorpay!({
      key: o.keyId, order_id: o.orderId, amount: o.amount, currency: "INR", name: "YatraKhoj", description: `${plan} plan for ${o.name}`,
      prefill: { contact: `+91${o.mobile}` }, theme: { color: "#15803d" },
      handler: async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        const c = await confirmPayment(r.razorpay_order_id, r.razorpay_payment_id, r.razorpay_signature);
        location.href = `?msg=${encodeURIComponent("error" in c ? c.error! : "pending" in c ? "Payment received, activating in a moment." : "Payment successful. Your plan is active.")}`;
      },
      modal: { ondismiss: () => setBusy(false) },
    });
    rzp.on("payment.failed", (r) => { markFailed(o.orderId, r.error.description); setMsg(`Payment failed: ${r.error.description}. You can try again.`); setBusy(false); });
    rzp.open();
  }
  return (
    <div>
      <button onClick={pay} disabled={busy} className="btn-primary h-10 w-full">{busy ? "Opening…" : label}</button>
      {msg && <p className="mt-1 text-xs text-red-600">{msg}</p>}
    </div>
  );
}
