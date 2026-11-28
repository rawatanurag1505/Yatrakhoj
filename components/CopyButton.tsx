"use client";
import { useState } from "react";
import { Check, Copy } from "@phosphor-icons/react";
export default function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn-ghost h-9 px-4" onClick={() => navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 2000); })}>
      {done ? <Check size={16} /> : <Copy size={16} />}{done ? "Copied" : label}
    </button>
  );
}
