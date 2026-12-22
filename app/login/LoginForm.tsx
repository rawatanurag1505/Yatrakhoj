"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowLeft } from "@phosphor-icons/react";
import { loginWithEmail, sendCode, signUp, verifyCode } from "./actions";

export function EmailForm({ next, codes, reset }: { next: string; codes: boolean; reset: boolean }) {
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [err, setErr] = useState("");
  const [sentTo, setSentTo] = useState(""), [code, setCode] = useState("");
  const [pending, start] = useTransition();
  return (
    <form action={() => start(async () => { setErr(""); const r = await loginWithEmail(email, password, next, code); if (r?.error) setErr(r.error); if (r?.sentTo) setSentTo(r.sentTo); })} className="space-y-5">
      <div className="field"><label htmlFor="email" className="label">Email</label>
        <input id="email" type="email" required maxLength={120} autoComplete="username" autoFocus value={email} onChange={(e) => { setEmail(e.target.value); setSentTo(""); setCode(""); }} className="input" /></div>
      <div className="field"><label htmlFor="pw" className="label">Password</label>
        <input id="pw" type="password" required maxLength={200} autoComplete="current-password" value={password} onChange={(e) => { setPassword(e.target.value); setSentTo(""); setCode(""); }} className="input" />
        <p className="hint">{reset ? <Link href="/login/reset" className="font-semibold text-pine-700 underline">Forgot password?</Link> : codes ? "Forgot it? Log in with a mobile code and set a new one under My account." : "Forgot it? Contact YatraKhoj support."}</p></div>
      {sentTo && <div className="field"><label htmlFor="ecode" className="label">Code sent to your mobile ending {sentTo}</label>
        <input id="ecode" required pattern="[0-9]{6}" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="input text-center font-mono text-xl tracking-[0.5em]" /></div>}
      {err && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      <button disabled={pending} className="btn-primary h-12 w-full">{pending ? "Checking…" : sentTo ? "Verify and log in" : "Log in"}</button>
    </form>
  );
}

// Used while SMS codes are off (OTP_ENABLED=0)
export function SignupForm({ next }: { next: string }) {
  const [v, setV] = useState({ name: "", mobile: "", email: "", password: "" }), [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const field = (k: keyof typeof v) => ({ id: k, value: v[k], required: true, className: "input", onChange: (e: { target: { value: string } }) => setV({ ...v, [k]: k === "mobile" ? e.target.value.replace(/\D/g, "").slice(0, 10) : e.target.value }) });
  return (
    <form action={() => start(async () => { setErr(""); const r = await signUp(v, next); if (r?.error) setErr(r.error); })} className="space-y-5">
      <div className="field"><label htmlFor="name" className="label">Your name</label><input {...field("name")} maxLength={60} autoComplete="name" /></div>
      <div className="field"><label htmlFor="mobile" className="label">Mobile number</label><input {...field("mobile")} pattern="[0-9]{10}" inputMode="numeric" autoComplete="tel-national" placeholder="10 digits" />
        <p className="hint">Enquiries and listings are tied to this number.</p></div>
      <div className="field"><label htmlFor="email" className="label">Email</label><input {...field("email")} type="email" maxLength={120} autoComplete="username" /></div>
      <div className="field"><label htmlFor="password" className="label">Password</label><input {...field("password")} type="password" minLength={8} maxLength={200} autoComplete="new-password" />
        <p className="hint">At least 8 characters.</p></div>
      {err && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      <button disabled={pending} className="btn-primary h-12 w-full">{pending ? "Creating…" : "Create account"}</button>
    </form>
  );
}

export default function LoginForm({ next, admin, signup }: { next: string; admin: boolean; signup?: boolean }) {
  const [details, setDetails] = useState({ name: "", email: "", password: "" });
  const field = (k: keyof typeof details) => ({ id: k, value: details[k], onChange: (e: { target: { value: string } }) => setDetails({ ...details, [k]: e.target.value }), className: "input" });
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
    const r = await verifyCode(mobile, String(fd.get("code") ?? ""), String(fd.get("password") ?? ""), next, signup ? details : undefined);
    if (r?.error) setErr(r.error);
  });
  const error = err && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>;

  return step === "mobile" ? (
    <form action={send} className="space-y-5">
      {signup && <div className="field"><label htmlFor="name" className="label">Your name</label><input {...field("name")} required maxLength={60} autoComplete="name" /></div>}
      <div className="field">
        <label htmlFor="mobile" className="label">Mobile number</label>
        <div className="flex items-center rounded-xl border border-gray-300 bg-white focus-within:border-pine-500 focus-within:shadow-[0_0_0_4px_color-mix(in_oklch,var(--color-pine-400)_22%,transparent)]">
          <span className="border-r border-gray-200 px-3.5 font-mono text-gray-500">+91</span>
          <input id="mobile" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))} required pattern="[0-9]{10}" inputMode="numeric" autoComplete="tel-national" autoFocus={!signup}
            placeholder="98765 43210" className="h-12 min-w-0 flex-1 !border-0 bg-transparent px-3.5 font-mono text-base tracking-wide !shadow-none" />
        </div>
        <p className="hint">We&apos;ll text you a one-time code. Standard SMS rates may apply.</p>
      </div>
      {signup && <>
        <div className="field"><label htmlFor="email" className="label">Email (optional)</label><input {...field("email")} type="email" maxLength={120} autoComplete="email" required={!!details.password} />
          <p className="hint">Add one with a password to log in without a code. We email a link to confirm it first.</p></div>
        <div className="field"><label htmlFor="password" className="label">Password (needed with an email)</label><input {...field("password")} type="password" minLength={8} maxLength={200} autoComplete="new-password" required={!!details.email} /></div>
      </>}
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
      <button disabled={pending} className="btn-primary h-12 w-full">{pending ? "Checking…" : signup ? "Verify and create account" : "Verify and log in"}</button>
      <div className="flex justify-between text-sm">
        <button type="button" onClick={() => { setStep("mobile"); setErr(""); }} className="flex items-center gap-1 text-gray-500 hover:text-ink"><ArrowLeft size={14} />Change number</button>
        <button type="button" onClick={send} disabled={pending} className="font-medium text-pine-700 hover:text-pine-900 disabled:opacity-50">Resend code</button>
      </div>
    </form>
  );
}
