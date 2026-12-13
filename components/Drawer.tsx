"use client";
import { X } from "@phosphor-icons/react";
import { useRef } from "react";

// A button that opens its form in a side panel. The native <dialog> gives the focus trap, Esc and backdrop.
// It closes on submit, so the page's own message is visible; what was typed stays if it is just closed.
export default function Drawer({ label, title, ariaLabel, icon, primary, children }: {
  label: string; title?: string; ariaLabel?: string; icon?: React.ReactNode; primary?: boolean; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null), shut = () => ref.current?.close();
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={ariaLabel} onClick={() => ref.current?.showModal()} className={`${primary ? "btn-primary" : "btn-ghost"} h-10 px-4`}>{icon}{label}</button>
      <dialog ref={ref} aria-label={ariaLabel ?? title ?? label} className="drawer" onClick={(e) => e.target === ref.current && shut()} onSubmit={shut}>
        <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-5 py-4">
          <h2 className="text-lg font-bold tracking-tight text-pine-900">{title ?? label}</h2>
          <button type="button" onClick={shut} aria-label="Close" className="grid size-9 place-items-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-pine-900"><X size={18} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5 text-left text-sm font-normal">{children}</div>
      </dialog>
    </>
  );
}
