"use client";
import { ShareNetwork } from "@phosphor-icons/react";
import { useState } from "react";

// PROF-09: the phone's own share sheet; elsewhere copy the link or send it on WhatsApp
export default function ShareButton({ title }: { title: string }) {
  const [open, setOpen] = useState(false), [copied, setCopied] = useState(false);
  const share = async () => {
    if (navigator.share) return navigator.share({ title, url: location.href }).catch(() => {}); // closing the sheet isn't an error
    setOpen((o) => !o);
  };
  return (
    // the choices sit in the same row: a floating menu would slide under the photo gallery
    <span className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={share} aria-expanded={open} className="flex items-center gap-1 font-bold text-pine-800 hover:underline"><ShareNetwork size={16} />Share</button>
      {open && (<>
        <button type="button" className="underline" onClick={() => navigator.clipboard.writeText(location.href).then(() => setCopied(true))}>{copied ? "Link copied" : "Copy link"}</button>
        <a className="underline" target="_blank" rel="noopener" href="#" onClick={(e) => { e.currentTarget.href = `https://wa.me/?text=${encodeURIComponent(`${title} ${location.href}`)}`; }}>WhatsApp</a>
      </>)}
    </span>
  );
}
