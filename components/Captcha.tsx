"use client";
import { useEffect, useRef } from "react";
import type { CaptchaAction } from "@/lib/captcha";

// reCAPTCHA v3: the send is held for a moment while Google gives a one-time answer, which goes along in a hidden field.
// Google's script loads only once someone starts on the form, not for everyone who views the page.
type Recaptcha = { ready(fn: () => void): void; execute(key: string, o: { action: string }): PromiseLike<string> };
declare global { interface Window { grecaptcha?: Recaptcha } }

let loading: Promise<Recaptcha> | null = null;
const load = (siteKey: string, lang: string) => (loading ??= new Promise((done, fail) => {
  const s = document.createElement("script");
  s.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(siteKey)}&hl=${lang}`;
  s.async = true;
  const drop = () => { loading = null; s.remove(); fail(); };
  s.onload = () => (window.grecaptcha ? window.grecaptcha.ready(() => done(window.grecaptcha!)) : drop());
  s.onerror = drop;
  document.head.append(s);
}));

export default function Captcha({ siteKey, action, lang = "en" }: { siteKey: string; action: CaptchaAction; lang?: "en" | "hi" }) {
  const field = useRef<HTMLTextAreaElement>(null), hi = lang === "hi";
  useEffect(() => {
    const el = field.current, form = el?.closest("form");
    if (!el || !form) return;
    let waiting = false, answered = false;
    const start = () => void load(siteKey, lang).catch(() => {});
    const hold = async (e: SubmitEvent) => {
      if (answered) return; // our own resubmit, answer attached
      e.preventDefault();
      window.dispatchEvent(new Event("yk-held")); // not sent yet: what follows is not a double click
      if (waiting) return;
      waiting = true;
      const button = e.submitter;
      button?.setAttribute("aria-busy", "true");
      try {
        const answer = load(siteKey, lang).then((g) => g.execute(siteKey, { action }));
        el.value = await Promise.race([answer, new Promise<never>((_, no) => setTimeout(no, 8000))]);
      } catch { el.value = ""; } // blocked or too slow: the server says so, and the form never hangs
      button?.removeAttribute("aria-busy");
      waiting = false;
      if (!form.isConnected) return;
      answered = true;
      window.dispatchEvent(new Event("yk-held"));
      form.requestSubmit(button); // sends within this call
      answered = false; // an answer works once
    };
    const begin = ["focusin", "pointerdown", "input"];
    begin.forEach((n) => form.addEventListener(n, start));
    form.addEventListener("submit", hold);
    return () => { begin.forEach((n) => form.removeEventListener(n, start)); form.removeEventListener("submit", hold); };
  }, [siteKey, action, lang]);
  const link = "underline";
  return (
    <>
      <textarea ref={field} name="g-recaptcha-response" hidden readOnly />
      <p className="text-xs text-gray-500">
        {hi ? "यह साइट reCAPTCHA से सुरक्षित है; Google की " : "This site is protected by reCAPTCHA and the Google "}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className={link}>Privacy Policy</a> {hi ? "और" : "and"} <a href="https://policies.google.com/terms" target="_blank" rel="noopener noreferrer" className={link}>Terms of Service</a>{hi ? " लागू हैं।" : " apply."}
      </p>
      <noscript><p className="text-sm text-red-700">{hi ? "यह फ़ॉर्म भेजने के लिए JavaScript चालू करें।" : "Turn on JavaScript to send this form."}</p></noscript>
    </>
  );
}
