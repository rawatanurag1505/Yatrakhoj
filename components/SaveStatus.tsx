"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { SAVED_COOKIE } from "@/lib/saved";

// Feedback for every server action: "Saving…", then "Saved" / "Updated" / "Deleted" (or the page's own message), and no
// second send while the first is still on its way. Drafts.tsx hears about each result through the yk-done event.
// ponytail: it watches window.fetch for Next's server action header, so no form needs wiring; recheck on a Next upgrade.
const OFFLINE = "No connection, so nothing was saved yet. What you typed is kept: press Save again once you're back online.";
const UNSURE = "We couldn't confirm that saved. Reload and check before saving again.";
const REFUSED = "That didn't save. Reload the page, then try again. What you typed is kept.";
const HINDI: Record<string, string> = { "Saving…": "सेव हो रहा है…", Saved: "सेव हो गया", Updated: "अपडेट हो गया", Deleted: "हटा दिया गया", [OFFLINE]: "इंटरनेट नहीं है, इसलिए सेव नहीं हुआ। आपका लिखा हुआ रखा है; कनेक्शन आने पर फिर सेव करें।", [UNSURE]: "पक्का नहीं कि सेव हुआ। पेज दोबारा खोलकर देखें, फिर सेव करें।", [REFUSED]: "सेव नहीं हुआ। पेज दोबारा खोलें और फिर कोशिश करें। आपका लिखा हुआ रखा है।" };
type Toast = { text: string; tone: "ok" | "wait" | "info" | "bad"; n: number };

const cookie = () => document.cookie.split("; ").find((c) => c.startsWith(SAVED_COOKIE + "="))?.split("=")[1];
const forget = () => { document.cookie = `${SAVED_COOKIE}=; path=/; max-age=0`; };

export default function SaveStatus() {
  const [toast, setToast] = useState<Toast | null>(null), n = useRef(0), path = usePathname(), at = useRef(path);
  at.current = path;

  useEffect(() => {
    const real = window.fetch;
    const say = (text: string, tone: Toast["tone"]) => setToast({ text: document.documentElement.lang === "hi" ? HINDI[text] ?? text : text, tone, n: ++n.current });
    let next: { form: HTMLFormElement; button: HTMLElement | null; at: number } | null = null, busy: HTMLFormElement | null = null;
    const submit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      // sending with no connection would break the page: hold it and say so
      if (!navigator.onLine) { e.preventDefault(); e.stopImmediatePropagation(); say(OFFLINE, "bad"); return; }
      // a second click can land before the request has even left, so a form just submitted counts as busy too
      if (form === busy || (next?.form === form && Date.now() - next.at < 1000)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      next = { form, button: e.submitter, at: Date.now() };
    };
    const held = () => { next = null; };
    // on a data-no-enter form Save does something public (it publishes a post): Enter in a box must not press it
    const enter = (e: KeyboardEvent) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.type !== "file" && e.target.form?.hasAttribute("data-no-enter")) e.preventDefault(); };
    window.addEventListener("keydown", enter);
    window.addEventListener("submit", submit, true);
    window.addEventListener("yk-held", held);
    window.fetch = async (input, init) => {
      // signing in and out are server actions too, but saving is not what they are doing
      if (!init?.headers || !new Headers(init.headers).has("next-action") || /\/login/.test(at.current)) return real(input, init);
      const sent = next && Date.now() - next.at < 2000 ? next : null; // an older submit was not what started this
      next = null;
      if (sent?.form.hasAttribute("data-quiet") || (!sent && /\/billing$/.test(at.current))) return real(input, init);
      forget();
      if (sent) { busy = sent.form; sent.button?.setAttribute("aria-busy", "true"); say("Saving…", "wait"); }
      const finish = () => { if (sent) { busy = null; sent.button?.removeAttribute("aria-busy"); } };
      try {
        const res = await real(input, init), saved = cookie(), to = res.headers.get("x-action-redirect")?.split(";")[0];
        const q = to ? new URL(to, location.href).searchParams : null, err = q?.get("err"), msg = q?.get("msg") ?? q?.get("ok");
        forget();
        finish();
        if (!res.ok && !to) say(REFUSED, "bad");
        else if (err) say(err, "bad");
        else if (msg || saved) say(msg ?? saved!, saved ? "ok" : "info"); // a message without a write claims nothing
        else setToast(null);
        // before React redraws the page, so a saved form's draft is gone by the time it is reset
        window.dispatchEvent(new CustomEvent("yk-done", { detail: { form: sent?.form, ok: !!saved && !err } }));
        return res;
      } catch (e) {
        finish();
        say(UNSURE, "bad");
        throw e;
      }
    };
    return () => { window.fetch = real; window.removeEventListener("submit", submit, true); window.removeEventListener("yk-held", held); window.removeEventListener("keydown", enter); };
  }, []);

  useEffect(() => {
    if (!toast || toast.tone === "wait") return;
    const t = setTimeout(() => setToast(null), toast.tone === "bad" ? 8000 : 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const tone = { ok: "bg-green-600 text-white", wait: "bg-gray-800 text-white", info: "bg-gray-800 text-white", bad: "bg-red-700 text-white" };
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex justify-center px-4 print:hidden">
      {toast && <p key={toast.n} className={`max-w-lg rounded-xl px-5 py-3 text-sm font-semibold shadow-lg ${tone[toast.tone]}`}>{toast.text}</p>}
    </div>
  );
}
