"use client";
import { useState } from "react";
import { WhatsappLogo } from "@phosphor-icons/react";
import type { Field } from "@/lib/enquiry";
import { tr, type Lang } from "@/lib/i18n";
import { track, trafficSource } from "./Track";
export default function EnquiryForm({ businessId, fields, name, mobile, lang, prefill = {} }: { businessId: number; fields: Field[]; name: string; mobile: string; lang: Lang; prefill?: Record<string, string | undefined> }) {
  const T = (s: string) => tr(lang, s);
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true); setErr("");
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const { name, mobile, ...details } = f;
    const r = await fetch("/api/enquiries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ businessId, name, mobile, details, source: trafficSource() }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setBusy(false); return setErr(j.error ?? T("Something went wrong. Try again.")); }
    form.dispatchEvent(new Event("yk-saved", { bubbles: true })); // accepted: drop the kept draft
    track([{ type: "whatsapp_click", businessId, props: { page: "business" } }]);
    // GA4 conversion, if analytics is on. No name or mobile is sent to Google.
    (window as { gtag?: (...a: unknown[]) => void }).gtag?.("event", "generate_lead", { business_id: businessId });
    window.location.href = j.url; // enquiry already saved server-side (ENQ-04)
  }
  return (
    <form data-draft-form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
        <div className="field"><label htmlFor="enq-name" className="label">{T("Your name")}</label>
          <input id="enq-name" name="name" required defaultValue={name} autoComplete="name" className="input" /></div>
        <div className="field"><label htmlFor="enq-mobile" className="label">{T("Mobile")}</label>
          <input id="enq-mobile" name="mobile" required pattern="[0-9]{10}" inputMode="numeric" autoComplete="tel-national" defaultValue={mobile} placeholder={T("10 digits")} className="input font-mono" /></div>
        {fields.map((f) => (
          <div key={f.name} className="field"><label htmlFor={`enq-${f.name}`} className="label">{f.label}</label>
            <input id={`enq-${f.name}`} name={f.name} type={f.type ?? "text"} defaultValue={prefill[f.name]?.slice(0, 100)} className="input" /></div>
        ))}
      </div>
      {err && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      <button disabled={busy} className="btn-primary h-12 w-full text-[15px]"><WhatsappLogo size={20} weight="fill" />{busy ? T("Opening WhatsApp…") : T("Enquire on WhatsApp")}</button>
      <p className="hint text-center">{T("Your message goes straight to the owner. We keep a copy so they can follow up.")}</p>
    </form>
  );
}
