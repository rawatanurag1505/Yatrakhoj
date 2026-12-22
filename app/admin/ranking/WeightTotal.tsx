"use client";
import { useEffect, useState } from "react";

// Live total of the six weight inputs so an admin sees at once whether they add up to 100.
export default function WeightTotal({ names }: { names: string[] }) {
  const [total, setTotal] = useState<number | null>(null);
  useEffect(() => {
    const form = document.querySelector<HTMLFormElement>("form[data-ranking]");
    if (!form) return;
    const read = () => setTotal(names.reduce((s, n) => s + Number((form.elements.namedItem(n) as HTMLInputElement | null)?.value || 0), 0));
    read();
    form.addEventListener("input", read);
    return () => form.removeEventListener("input", read);
  }, [names]);
  const off = total !== null && Math.abs(total - 100) > 0.01;
  return (
    <p className="text-sm text-gray-600" aria-live="polite">
      Weights total: <span className={`font-mono font-semibold ${off ? "text-red-700" : "text-pine-900"}`}>{total === null ? "—" : total}</span>
      {off && " — must add up to 100."}
    </p>
  );
}
