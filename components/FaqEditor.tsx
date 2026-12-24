"use client";
import { useState } from "react";
import type { Faq } from "@/lib/blog";
import { useDraftInput } from "@/lib/useDraftInput";

// The article's FAQ list. The form receives it as JSON in the hidden "faqs" field.
const btn = "rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-sm font-semibold text-gray-700 hover:border-pine-600 disabled:opacity-40";

export default function FaqEditor({ initial, name = "faqs", emptyHint }: { initial: Faq[]; name?: string; emptyHint?: string }) {
  const [rows, setRows] = useState<Faq[]>(initial);
  const set = (next: Faq[]) => { setRows(next); window.dispatchEvent(new CustomEvent("yk-faq", { detail: next.filter((r) => r.q.trim() && r.a.trim()).length })); };
  const edit = (i: number, k: keyof Faq, v: string) => set(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const move = (i: number, d: number) => { const n = [...rows]; [n[i], n[i + d]] = [n[i + d], n[i]]; set(n); };
  const json = JSON.stringify(rows.filter((r) => r.q.trim() && r.a.trim())), hidden = useDraftInput(json, (v) => set(JSON.parse(v)));
  return (
    <div className="space-y-3">
      <input ref={hidden} data-draft data-initial={JSON.stringify(initial.filter((r) => r.q.trim() && r.a.trim()))} type="hidden" name={name} value={json} />
      {rows.map((r, i) => (
        <div key={i} className="space-y-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold tracking-wide text-gray-500 uppercase">Question {i + 1}</span>
            <span className="flex gap-1.5">
              <button type="button" className={btn} disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">↑</button>
              <button type="button" className={btn} disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label="Move down">↓</button>
              <button type="button" className={`${btn} text-red-700`} onClick={() => set(rows.filter((_, j) => j !== i))}>Remove</button>
            </span>
          </div>
          <input value={r.q} maxLength={200} onChange={(e) => edit(i, "q", e.target.value)} placeholder="How many days are needed for the Char Dham Yatra?" aria-label={`Question ${i + 1}`} className="input w-full bg-white" />
          <textarea value={r.a} maxLength={1500} rows={3} onChange={(e) => edit(i, "a", e.target.value)} placeholder="The answer. You can use **bold** and [links](/chopta)." aria-label={`Answer ${i + 1}`} className="input w-full bg-white" />
        </div>
      ))}
      <button type="button" className="rounded-xl border border-dashed border-pine-600 px-4 py-2 text-sm font-bold text-pine-700 hover:bg-pine-50" onClick={() => set([...rows, { q: "", a: "" }])}>+ Add a question</button>
      {!rows.length && <p className="hint">{emptyHint ?? "No questions yet. They appear at the end of the article as collapsible items, and as FAQ markup for search engines."}</p>}
    </div>
  );
}
