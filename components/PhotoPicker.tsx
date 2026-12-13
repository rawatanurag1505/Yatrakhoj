"use client";
import { useEffect, useState } from "react";
import { Camera } from "@phosphor-icons/react/dist/ssr";

const TYPES = ["image/jpeg", "image/png", "image/webp"];

// Previews and early warnings only: lib/photos.ts checks every file again on the server
async function problem(files: File[], max: number) {
  if (files.length > max) return `Choose ${max} photos or fewer.`;
  for (const f of files) {
    if (!TYPES.includes(f.type)) return `${f.name}: upload a JPG, PNG or WebP image.`;
    if (f.size > 10 * 1024 * 1024) return `${f.name}: photo must be 10 MB or smaller.`;
    const img = await createImageBitmap(f).catch(() => null);
    if (!img) return `${f.name}: this file is not a picture we can read.`;
    if (Math.max(img.width, img.height) < 800) return `${f.name}: photo must be at least 800 px on the long side.`;
  }
  return "";
}

export default function PhotoPicker({ max }: { max: number }) {
  const [urls, setUrls] = useState<string[]>([]), [error, setError] = useState("");
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  async function pick(input: HTMLInputElement) {
    const files = [...(input.files ?? [])];
    setUrls(files.map((f) => URL.createObjectURL(f)));
    input.setCustomValidity("Checking the photos…"); // holds the send until the check is done
    const found = await problem(files, max);
    input.setCustomValidity(found);
    setError(found);
  }
  return (
    <div className="space-y-3">
      <label className="flex cursor-pointer flex-wrap items-center gap-4 rounded-2xl border border-dashed border-gray-300 bg-pine-50/40 p-5 hover:border-pine-600 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-pine-600">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-white text-pine-700 shadow-[0_6px_16px_rgba(18,59,93,0.10)]"><Camera size={24} /></span>
        <span className="min-w-0 flex-1 basis-52"><span className="block font-semibold text-pine-800">{urls.length ? `${urls.length} chosen. Tap to choose again` : "Choose photos"}</span>
          <span className="hint">Up to {max}. JPG, PNG or WebP, 10 MB each, at least 800 px wide. Location data is removed.</span></span>
        <input type="file" name="photos" accept={TYPES.join(",")} multiple className="sr-only" onChange={(e) => pick(e.currentTarget)} aria-describedby="photo-error" />
      </label>
      {urls.length > 0 && <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">{urls.map((u, i) => (
        <li key={u} className="relative"><img src={u} alt={`Photo ${i + 1}`} className="aspect-[4/3] w-full rounded-lg object-cover" />
          {i === 0 && <span className="absolute bottom-1 left-1 rounded-full bg-white/90 px-2 text-[11px] font-semibold text-pine-800">Cover</span>}</li>))}</ul>}
      <p id="photo-error" role="alert" className="text-sm text-red-700 empty:hidden">{error}</p>
    </div>
  );
}
