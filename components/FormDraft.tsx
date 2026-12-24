"use client";
import { useEffect, useRef, useState } from "react";

// BIZ-02: keeps what's typed on this device until the server accepts it (ClearDraft), and shows how much is filled in.
// The page gives it a new key after a rejected send, so it remounts and puts the typed values back.
export default function FormDraft({ name, children }: { name: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null), [percent, setPercent] = useState(0), [restored, setRestored] = useState(false);
  const fields = () => [...(box.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input:not([type=hidden]):not([type=password]):not([type=file]):not([type=checkbox]), textarea, select") ?? [])].filter((f) => f.name);
  const boxes = () => [...(box.current?.querySelectorAll<HTMLInputElement>("input[type=checkbox]") ?? [])];
  const measure = () => { const f = fields(); setPercent(f.length ? Math.round((f.filter((x) => x.value.trim()).length / f.length) * 100) : 0); };
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(name) ?? "{}") as Record<string, string>;
      for (const f of fields()) if (saved[f.name]) f.value = saved[f.name];
      // with nothing kept, the boxes stay as the page ticked them
      if (Object.keys(saved).length) for (const c of boxes()) c.checked = !!saved[c.name]?.split(",").includes(c.value);
      setRestored(Object.keys(saved).length > 0);
    } catch { /* a broken draft is ignored */ }
    measure();
  }, [name]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = () => {
    measure();
    try {
      const ticked: Record<string, string> = {};
      for (const c of boxes()) if (c.checked) ticked[c.name] = ticked[c.name] ? `${ticked[c.name]},${c.value}` : c.value;
      localStorage.setItem(name, JSON.stringify({ ...Object.fromEntries(fields().filter((f) => f.value).map((f) => [f.name, f.value])), ...ticked }));
    } catch { /* private mode */ }
  };
  return (
    <div ref={box} data-nodraft onInput={save} onChange={save} className="space-y-3">
      <p className="text-sm text-gray-600" aria-live="polite">{percent}% filled in.{restored && " We brought back what you typed last time."}</p>
      <progress value={percent} max={100} className="h-1.5 w-full accent-[var(--color-green-600)]">{percent}%</progress>
      {children}
    </div>
  );
}
