"use client";
import { useEffect, useRef, useState } from "react";

// BIZ-02: keeps what's typed on this device until the form is sent, and shows how much is filled in
export default function FormDraft({ name, children }: { name: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null), [percent, setPercent] = useState(0), [restored, setRestored] = useState(false);
  const fields = () => [...(box.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input:not([type=hidden]):not([type=password]):not([type=file]), textarea, select") ?? [])].filter((f) => f.name);
  const measure = () => { const f = fields(); setPercent(f.length ? Math.round((f.filter((x) => x.value.trim()).length / f.length) * 100) : 0); };
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(name) ?? "{}") as Record<string, string>;
      for (const f of fields()) if (saved[f.name]) f.value = saved[f.name];
      setRestored(Object.keys(saved).length > 0);
    } catch { /* a broken draft is ignored */ }
    measure();
  }, [name]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = () => {
    measure();
    try { localStorage.setItem(name, JSON.stringify(Object.fromEntries(fields().filter((f) => f.value).map((f) => [f.name, f.value])))); } catch { /* private mode */ }
  };
  return (
    <div ref={box} onInput={save} onChange={save} onSubmit={() => localStorage.removeItem(name)} className="space-y-3">
      <p className="text-sm text-gray-600" aria-live="polite">{percent}% filled in.{restored && " We brought back what you typed last time."}</p>
      <progress value={percent} max={100} className="h-1.5 w-full accent-[var(--color-green-600)]">{percent}%</progress>
      {children}
    </div>
  );
}
