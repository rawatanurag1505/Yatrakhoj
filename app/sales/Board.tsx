"use client";
import Link from "next/link";
import { useState } from "react";
import { Phone } from "@phosphor-icons/react";
import { moveStage } from "./actions";

export type Card = { id: number; name: string; place: string; contact: string; mobile: string; stage: string; followUp: string | null; overdue: boolean; owner: string | null };

// CRM-02: drag a card between stages, or use the select on the card (touch screens and keyboards).
// Paid can't be chosen: it is set when a payment activates.
export default function Board({ cards: initial, stages }: { cards: Card[]; stages: [string, string][] }) {
  const [cards, setCards] = useState(initial), [drag, setDrag] = useState<number | null>(null), [over, setOver] = useState<string | null>(null);
  async function move(id: number, stage: string) {
    const c = cards.find((x) => x.id === id);
    if (!c || c.stage === stage) return;
    if (stage === "paid") return alert("Paid is set automatically when the payment is approved or captured.");
    let reason = "";
    if (stage === "lost" && !(reason = prompt(`Why was ${c.name} lost?`)?.trim() ?? "")) return;
    setCards((cs) => cs.map((x) => (x.id === id ? { ...x, stage } : x)));
    const r = await moveStage(id, stage, reason);
    if ("error" in r) { setCards((cs) => cs.map((x) => (x.id === id ? { ...x, stage: c.stage } : x))); alert(r.error); }
  }
  return (
    <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {stages.map(([k, label]) => {
        const col = cards.filter((c) => c.stage === k);
        return (
          <section key={k} aria-label={label} onDragOver={(e) => { e.preventDefault(); setOver(k); }} onDragLeave={() => setOver(null)}
            onDrop={(e) => { e.preventDefault(); setOver(null); setDrag(null); if (drag) move(drag, k); }}
            className={`flex flex-col gap-2 self-stretch rounded-xl border p-2 transition-colors sm:min-h-32 ${over === k ? "border-pine-600 bg-pine-50" : "border-transparent bg-gray-100"}`}>
            <h3 className="flex items-center justify-between px-2 pt-1 text-sm font-semibold text-pine-900">{label}<span className="font-mono text-gray-500">{col.length}</span></h3>
            {!col.length && <p className="px-2 pb-1 text-xs text-gray-500 max-sm:hidden">{k === "paid" ? "Fills in from payments" : "Drop a card here"}</p>}
            {col.map((c) => (
              <article key={c.id} draggable={c.stage !== "paid"} onDragStart={() => setDrag(c.id)} onDragEnd={() => setDrag(null)}
                className={`space-y-1.5 rounded-xl border border-gray-200 bg-white p-3 text-sm ${c.stage !== "paid" ? "cursor-grab active:cursor-grabbing" : ""} ${drag === c.id ? "opacity-50" : ""}`}>
                <Link href={`/sales/p/${c.id}`} className="block font-medium leading-snug hover:underline">{c.name}</Link>
                <p className="text-xs text-gray-500">{c.place}{c.owner && ` · ${c.owner}`}</p>
                <a href={`tel:+91${c.mobile}`} className="flex items-center gap-1 font-mono text-xs text-pine-700 hover:underline"><Phone size={12} />{c.contact} · {c.mobile}</a>
                {c.followUp && <p className={`text-xs ${c.overdue ? "font-medium text-red-700" : "text-gray-600"}`}>{c.overdue ? "Overdue: " : "Follow up "}{c.followUp}</p>}
                {c.stage !== "paid" && (
                  <select aria-label={`Move ${c.name}`} value={c.stage} onChange={(e) => move(c.id, e.target.value)} className="h-8 w-full px-2 text-xs">
                    {stages.filter(([s]) => s !== "paid").map(([s, l]) => <option key={s} value={s}>{l}</option>)}
                  </select>
                )}
              </article>
            ))}
          </section>
        );
      })}
    </div>
  );
}
