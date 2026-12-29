"use client";
import { useState } from "react";

const choose = (choice: "yes" | "no" | "reset") => fetch("/api/consent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ choice }) });

// The first-visit banner. Accept reloads once so the tracking tools and the page's own events start on this page; Decline just closes it.
export function ConsentBanner({ text, accept, decline }: { text: string; accept: string; decline: string }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  const pick = (c: "yes" | "no") => choose(c).then(() => (c === "yes" ? location.reload() : setOpen(false)));
  return (
    <div role="region" aria-label="Analytics" className="fixed inset-x-0 bottom-0 z-50 border-t border-gray-200 bg-white p-4 shadow-lg print:hidden">
      <div className="shell flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="max-w-3xl text-gray-700">{text}</p>
        <div className="flex gap-2"><button onClick={() => pick("no")} className="chip h-10 px-4">{decline}</button><button onClick={() => pick("yes")} className="btn-primary h-10 px-4">{accept}</button></div>
      </div>
    </div>
  );
}

// Footer link: forget the choice and ask again
export function ConsentReset({ label }: { label: string }) {
  return <button onClick={() => choose("reset").then(() => location.reload())} className="hover:text-orange-300 hover:underline">{label}</button>;
}
