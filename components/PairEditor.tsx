"use client";
import { useState } from "react";
import { useDraftInput } from "@/lib/useDraftInput";

// Repeating title/text pairs for structured page content. The form receives the list as JSON in the hidden field `name`.
const btn = "rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-sm font-semibold text-gray-700 hover:border-pine-600 disabled:opacity-40";

export default function PairEditor({ name, initial, labels, maxA, maxB, maxItems, addLabel = "Add an item" }: {
  name: string; initial: { a: string; b: string }[]; labels: [string, string]; maxA: number; maxB: number; maxItems: number; addLabel?: string;
}) {
  const [rows, setRows] = useState(initial);
  const edit = (i: number, k: "a" | "b", v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const move = (i: number, d: number) => { const n = [...rows]; [n[i], n[i + d]] = [n[i + d], n[i]]; setRows(n); };
  const json = JSON.stringify(rows.filter((r) => r.a.trim() || r.b.trim())), hidden = useDraftInput(json, (v) => setRows(JSON.parse(v)));
  return (
    <div className="space-y-3">
      <input ref={hidden} data-draft data-initial={JSON.stringify(initial.filter((r) => r.a.trim() || r.b.trim()))} type="hidden" name={name} value={json} />
      {rows.map((r, i) => (
        <div key={i} className="space-y-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold tracking-wide text-gray-500 uppercase">{labels[0]} {i + 1}</span>
            <span className="flex gap-1.5">
              <button type="button" className={btn} disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">↑</button>
              <button type="button" className={btn} disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label="Move down">↓</button>
              <button type="button" className={`${btn} text-red-700`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button>
            </span>
          </div>
          <input value={r.a} required={!!(r.a.trim() || r.b.trim())} maxLength={maxA} onChange={(e) => edit(i, "a", e.target.value)} placeholder={labels[0]} aria-label={`${labels[0]} ${i + 1}`} className="input w-full bg-white" />
          <textarea value={r.b} required={!!(r.a.trim() || r.b.trim())} maxLength={maxB} rows={Math.min(12, Math.max(3, r.b.split("\n").length + 1))} onChange={(e) => edit(i, "b", e.target.value)} placeholder={labels[1]} aria-label={`${labels[1]} ${i + 1}`} className="input w-full bg-white" />
        </div>
      ))}
      <button type="button" disabled={rows.length >= maxItems} className="rounded-xl border border-dashed border-pine-600 px-4 py-2 text-sm font-bold text-pine-700 hover:bg-pine-50 disabled:opacity-40" onClick={() => setRows([...rows, { a: "", b: "" }])}>+ {addLabel}</button>
      {!rows.length && <p className="hint">Nothing added yet. Empty rows are ignored.</p>}
    </div>
  );
}
