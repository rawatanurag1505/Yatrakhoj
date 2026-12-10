"use client";
import { useEffect, useRef, useState } from "react";
import { localize } from "@/lib/langurl";
import type { Lang } from "@/lib/i18n";

type Item = { label: string; note?: string; href: string };
type Data = { destinations?: Item[]; businesses?: Item[]; categories?: Item[]; popular?: string[] };
const GROUPS: ["destinations" | "businesses" | "categories", string][] = [["destinations", "Destinations"], ["businesses", "Businesses"], ["categories", "Categories"]];
const KEY = "yk_recent"; // SRCH-04: last 10 searches, kept on this device (guests and signed-in alike; an account copy would need a server table)
const recents = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } };

// The search field: suggestions after two characters (SRCH-02), recent and popular searches when it is empty. Without JS it is still a plain input.
export default function SearchBox({ id, q, placeholder, className, lang }: { id: string; q: string; placeholder: string; className: string; lang: Lang }) {
  const [text, setText] = useState(q), [open, setOpen] = useState(false), [data, setData] = useState<Data>({}), [recent, setRecent] = useState<string[]>([]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => fetch(`/api/suggest?q=${encodeURIComponent(text)}`).then((r) => r.json()).then(setData).catch(() => {}), 150);
    return () => clearTimeout(t);
  }, [text, open]);
  useEffect(() => {
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", away);
    const form = box.current?.closest("form"), save = () => { const v = (form?.querySelector("input[name=q]") as HTMLInputElement)?.value.trim(); if (v) localStorage.setItem(KEY, JSON.stringify([v, ...recents().filter((r) => r !== v)].slice(0, 10))); };
    form?.addEventListener("submit", save);
    return () => { document.removeEventListener("mousedown", away); form?.removeEventListener("submit", save); };
  }, []);
  const typed = text.trim().length >= 2, go = (s: string) => `${localize(lang, "/search")}?q=${encodeURIComponent(s)}`;
  const link = "block rounded-lg px-3 py-2 text-left text-sm hover:bg-gray-100";
  return (
    <div ref={box} className="relative min-w-0 flex-1">
      <input id={id} name="q" value={text} autoComplete="off" onChange={(e) => setText(e.target.value)} onFocus={() => { setRecent(recents()); setOpen(true); }} onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        placeholder={placeholder} aria-expanded={open} aria-controls={`${id}-list`} className={className} />
      {open && (typed ? GROUPS.some(([k]) => data[k]?.length) : recent.length || data.popular?.length) ? (
        <div id={`${id}-list`} className="panel absolute inset-x-0 top-full z-20 mt-3 max-h-96 overflow-y-auto p-2 text-ink">
          {typed ? GROUPS.map(([k, title]) => !!data[k]?.length && (
            <div key={k}><p className="px-3 pt-2 pb-1 text-[10px] font-extrabold tracking-[0.12em] text-gray-500 uppercase">{title}</p>
              {data[k]!.map((i) => <a key={i.href} href={localize(lang, i.href)} className={link}>{i.label}{i.note && <span className="text-gray-500"> · {i.note}</span>}</a>)}</div>))
            : [["Recent searches", recent], ["Popular searches", data.popular ?? []]].map(([title, list]) => !!(list as string[]).length && (
              <div key={title as string}><p className="px-3 pt-2 pb-1 text-[10px] font-extrabold tracking-[0.12em] text-gray-500 uppercase">{title as string}</p>
                {(list as string[]).map((s) => <a key={s} href={go(s)} className={link}>{s}</a>)}</div>))}
        </div>
      ) : null}
    </div>
  );
}
