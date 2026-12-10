"use client";
import { useState, useTransition } from "react";
import { confirmMobile, startMobile } from "./actions";

export default function ChangeMobile() {
  const [mobile, setMobile] = useState(""), [sent, setSent] = useState(false), [msg, setMsg] = useState(""), [pending, go] = useTransition();
  const send = () => go(async () => { const r = await startMobile(mobile); r.error ? setMsg(r.error) : (setSent(true), setMsg(`Code sent to +91 ${mobile}.`)); });
  const confirm = (fd: FormData) => go(async () => { const r = await confirmMobile(mobile, String(fd.get("code") ?? "")); r.error ? setMsg(r.error) : (setSent(false), setMobile(""), setMsg("Mobile number changed.")); });
  return (
    <form action={confirm} className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="field"><label htmlFor="newmobile" className="label">New mobile number</label>
          <input id="newmobile" value={mobile} onChange={(e) => { setMobile(e.target.value.replace(/\D/g, "").slice(0, 10)); setSent(false); }} inputMode="numeric" autoComplete="tel-national" placeholder="98765 43210" className="input h-10 font-mono" /></div>
        <button type="button" onClick={send} disabled={pending || mobile.length !== 10} className="btn h-10 bg-gray-700 px-4 text-white">Send code</button>
      </div>
      {sent && <div className="flex flex-wrap items-end gap-2">
        <div className="field"><label htmlFor="code" className="label">6-digit code</label>
          <input id="code" name="code" required pattern="[0-9]{6}" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="input h-10 w-36 text-center font-mono tracking-[0.4em]" /></div>
        <button disabled={pending} className="btn-primary h-10 px-4">Change number</button></div>}
      {msg && <p role="status" className="text-sm text-gray-600">{msg}</p>}
    </form>
  );
}
