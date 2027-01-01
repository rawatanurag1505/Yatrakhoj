"use client";
import { useEffect, useState } from "react";

// Autosave for every form that sends data: what's typed stays on this device until the server has saved it, and comes
// back after a closed tab, a crash or a power cut. Opt out with data-nodraft. Forms sent by their own script opt in with
// data-draft-form and fire yk-saved on themselves once accepted. Editors name what the server sent in data-initial; those
// that keep their text in a hidden input also mark it data-draft and listen for yk-restore (lib/useDraftInput.ts).
// A kept field comes back only while the server still has what it had when the field was typed, so a newer save is never
// written over. A form with data-version (a post) is matched on that instead.
// Not kept: passwords, one-time codes, chosen files (they must be picked again), one-off reasons and the sign-in pages.
// ponytail: drafts never expire and don't follow the person to another device; posts also save on the server (PostAutosave).
type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type Value = string | boolean;
type Kept = { v?: string; f: [id: string, base: Value, value: Value][] };
const PREFIX = "yk_draft:";

const isField = (el: Element): el is Field => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
const all = (f: HTMLFormElement) => Array.from(f.elements).filter(isField).filter((el) => el.name && !el.name.startsWith("$") && el.name !== "g-recaptcha-response");
const fields = (f: HTMLFormElement) => all(f).filter((el) => !["password", "file", "submit", "button"].includes(el.type)
  && (el.type !== "hidden" || el.dataset.draft !== undefined) && !["reason", "website", "confirm"].includes(el.name)
  && el.getAttribute("autocomplete") !== "one-time-code" && el.dataset.nodraft === undefined);
const ticks = (el: Field): el is HTMLInputElement => el.type === "checkbox" || el.type === "radio";
const now = (el: Field): Value => (ticks(el) ? el.checked : el.value);
// what the server sent, whatever has been typed since
const initial = (el: Field): Value => el.dataset.initial ?? (ticks(el) ? el.defaultChecked : el instanceof HTMLSelectElement
  ? (Array.from(el.options).find((o) => o.defaultSelected) ?? el.options[0])?.value ?? "" : el.defaultValue);
// a box is known by what it stands for, not by where it sits, so a tick can't land on another row
const byId = (f: HTMLFormElement) => {
  const count: Record<string, number> = {};
  return new Map(fields(f).map((el) => [ticks(el) ? `${el.name}=${el.value}` : `${el.name}#${(count[el.name] = (count[el.name] ?? 0) + 1)}`, el]));
};

const eligible = (f: HTMLFormElement) => (f.method === "post" || !!f.getAttribute("action")?.startsWith("javascript:") || f.hasAttribute("data-draft-form"))
  && !f.closest("[data-nodraft]") && !f.querySelector("input[type=password]") && !location.pathname.includes("/login") && fields(f).length > 0;

const read = (key: string) => { try { return JSON.parse(localStorage.getItem(key) ?? "null") as Kept | null; } catch { return null; } };
const write = (key: string, kept: Kept | null) => {
  try {
    if (kept?.f.length) localStorage.setItem(key, JSON.stringify(kept));
    else localStorage.removeItem(key);
  } catch { /* storage full or private mode: the form still works */ }
};

function put(el: Field, v: Value) {
  if (ticks(el)) { if (el.type === "checkbox" || v) el.click(); return; }
  if (el.dataset.draft !== undefined) { el.dispatchEvent(new CustomEvent("yk-restore", { detail: v })); return; }
  // React only notices a value set through the element's own setter followed by an event
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, v);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

export default function Drafts({ user }: { user: number }) {
  const [restored, setRestored] = useState<string[]>([]);

  useEffect(() => {
    const lastKey = new WeakMap<HTMLFormElement, string>(), tried = new WeakMap<HTMLFormElement, string>(), sent = new WeakMap<HTMLFormElement, Map<string, Value>>();
    const keyOf = (f: HTMLFormElement) => {
      const ids = all(f).filter((el) => el.type === "hidden" && el.dataset.draft === undefined).map((el) => `${el.name}=${el.value}`).join("&");
      return `${PREFIX}${user}:${location.pathname}:${ids}|${[...new Set(fields(f).map((el) => el.name))].join(",")}`;
    };
    const gone = (key: string) => { write(key, null); setRestored((r) => r.filter((x) => x !== key)); };
    const bring = (f: HTMLFormElement) => {
      const key = keyOf(f), kept = read(key);
      if (!kept?.f) return;
      const list = byId(f), version = f.dataset.version;
      // a field the server has since changed (saved here or elsewhere) is left as the server has it
      const fresh = kept.f.filter(([id, base]) => { const el = list.get(id); return el && (version === undefined ? initial(el) === base : kept.v === version); });
      if (!fresh.length) return gone(key);
      let put1 = false;
      for (const [id, , value] of fresh) { const el = list.get(id)!; if (now(el) !== value) { put(el, value); put1 = true; } }
      if (put1) setRestored((r) => [...new Set([...r, key])]);
    };
    const keep = (f: HTMLFormElement | null) => {
      if (!f || !eligible(f)) return;
      const key = keyOf(f), version = f.dataset.version;
      const list = [...byId(f)].map(([id, el]) => [id, initial(el), now(el)] as [string, Value, Value]);
      const changed = list.filter(([, base, value]) => base !== value);
      lastKey.set(f, key);
      // a versioned form keeps every field: after a server autosave the page's defaults are out of date
      write(key, changed.length ? { v: version, f: version === undefined ? changed : list } : null);
    };
    const scan = () => {
      for (const f of Array.from(document.forms)) {
        if (!eligible(f) || tried.get(f) === keyOf(f)) continue;
        tried.set(f, keyOf(f));
        bring(f);
      }
    };
    const typed = (e: Event) => keep((e.target as Field).form);
    const submit = (e: Event) => {
      const f = e.target as HTMLFormElement;
      // signing out: nothing typed stays behind on a shared computer
      if (f.hasAttribute("data-quiet")) return Object.keys(localStorage).filter((k) => k.startsWith(PREFIX) || /^yk_\w+_draft$/.test(k)).forEach((k) => write(k, null));
      if (eligible(f)) sent.set(f, new Map([...byId(f)].map(([id, el]) => [id, now(el)])));
    };
    // accepted outside a server action (post autosave, enquiry); `newer` means more was typed while it was on its way
    const saved = (e: Event) => {
      const f = e.target as HTMLFormElement, key = lastKey.get(f);
      if (key) gone(key);
      if ((e as CustomEvent<{ newer?: boolean } | null>).detail?.newer) keep(f);
    };
    const done = (e: Event) => {
      const { form: f, ok } = (e as CustomEvent<{ form?: HTMLFormElement; ok: boolean }>).detail;
      if (!ok || !f) return;
      const key = lastKey.get(f), was = sent.get(f);
      if (!key) return;
      gone(key);
      // typed while the save was on its way: keep just that, measured against what was saved
      if (was && f.dataset.version === undefined) write(key, { f: [...byId(f)].flatMap(([id, el]) => (was.has(id) && was.get(id) !== now(el) ? [[id, was.get(id)!, now(el)] as [string, Value, Value]] : [])) });
    };
    // React empties a form after its action; put back whatever wasn't saved
    const reset = (e: Event) => { const f = e.target as HTMLFormElement; setTimeout(() => { if (f.isConnected && eligible(f)) bring(f); }); };
    let timer = setTimeout(scan, 300);
    const seen = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(scan, 300); });
    seen.observe(document.body, { childList: true, subtree: true });
    const events: [string, (e: Event) => void][] = [["input", typed], ["submit", submit], ["yk-saved", saved], ["yk-done", done], ["reset", reset]];
    events.forEach(([n, fn]) => window.addEventListener(n, fn, n === "submit"));
    return () => { clearTimeout(timer); seen.disconnect(); events.forEach(([n, fn]) => window.removeEventListener(n, fn, n === "submit")); };
  }, [user]);

  if (!restored.length) return null;
  const hi = typeof document !== "undefined" && document.documentElement.lang === "hi";
  return (
    <div className="fixed inset-x-0 bottom-20 z-[60] flex justify-center px-4 print:hidden">
      <p role="status" className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm text-gray-800 shadow-lg">
        {hi ? "आपका बिना सेव किया हुआ लिखा वापस ले आए हैं।" : "We brought back what you hadn't saved."}
        <button type="button" className="font-semibold text-red-700 underline" onClick={() => { restored.forEach((k) => localStorage.removeItem(k)); location.reload(); }}>{hi ? "हटाएँ" : "Discard"}</button>
        <button type="button" className="font-semibold text-pine-700 underline" onClick={() => setRestored([])}>{hi ? "ठीक है" : "Keep"}</button>
      </p>
    </div>
  );
}
