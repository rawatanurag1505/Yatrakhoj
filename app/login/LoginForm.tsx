"use client";
import { useState, useTransition } from "react";
import { ArrowLeft } from "@phosphor-icons/react";
import { sendCode, verifyCode } from "./actions";

export default function LoginForm({ next, admin }: { next: string; admin: boolean }) {
  const [mobile, setMobile] = useState("");
  const [step, setStep] = useState<"mobile" | "code">("mobile");
  const [msg, setMsg] = useState(""), [err, setErr] = useState("");
  const [pending, start] = useTransition();

  const send = () => start(async () => {
    setErr("");
    const r = await sendCode(mobile);
    if (r.error) return setErr(r.error);
    setStep("code");
    setMsg(`We sent a 6-digit code to +91 ${mobile.slice(0, 5)} ${mobile.slice(5)}`);
  });
  const verify = (fd: FormData) => start(async () => {
    setErr("");
    const r = await verifyCode(mobile, String(fd.get("code") ?? ""), String(fd.get("password") ?? ""), next);
    if (r?.error) setErr(r.error);
  });
  const error = err && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>;

  return step === "mobile" ? (
    <form action={send} className="space-y-5">
      <div className="field">
        <label htmlFor="mobile" className="label">Mobile number</label>
        <div className="flex items-center rounded-xl border border-gray-300 bg-white focus-within:border-pine-500 focus-within:shadow-[0_0_0_4px_color-mix(in_oklch,var(--color-pine-400)_22%,transparent)]">
          <span className="border-r border-gray-200 px-3.5 font-mono text-gray-500">+91</span>
          <input id="mobile" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))} required pattern="[0-9]{10}" inputMode="numeric" autoComplete="tel-national" autoFocus
            placeholder="98765 43210" className="h-12 min-w-0 flex-1 !border-0 bg-transparent px-3.5 font-mono text-base tracking-wide !shadow-none" />
        </div>
        <p className="hint">We&apos;ll text you a one-time code. Standard SMS rates may apply.</p>
      </div>
      {error}
      <button disabled={pending || mobile.length !== 10} className="btn-primary h-12 w-full">{pending ? "Sending…" : "Send code"}</button>
    </form>
  ) : (
    <form action={verify} className="space-y-5">
      <p className="text-sm text-gray-600">{msg}</p>
      <div className="field">
        <label htmlFor="code" className="label">Code</label>
        <input id="code" name="code" required pattern="[0-9]{6}" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} placeholder="------"
          className="h-14 w-full text-center font-mono text-2xl tracking-[0.6em]" />
      </div>
      {admin && <div className="field"><label htmlFor="password" className="label">Admin password</label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className="input" /></div>}
      {error}
      <button disabled={pending} className="btn-primary h-12 w-full">{pending ? "Checking…" : "Verify and sign in"}</button>
      <div className="flex justify-between text-sm">
        <button type="button" onClick={() => { setStep("mobile"); setErr(""); }} className="flex items-center gap-1 text-gray-500 hover:text-ink"><ArrowLeft size={14} />Change number</button>
        <button type="button" onClick={send} disabled={pending} className="font-medium text-pine-700 hover:text-pine-900 disabled:opacity-50">Resend code</button>
      </div>
    </form>
  );
}
