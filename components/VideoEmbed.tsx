"use client";
import { useState } from "react";
import { Play } from "@phosphor-icons/react";

// MEDIA-04: nothing from YouTube/Instagram loads until the traveller taps (low-bandwidth rule: no autoplaying video)
export default function VideoEmbed({ src, title, site }: { src: string; title: string; site: string }) {
  const [on, setOn] = useState(false);
  return on
    ? <iframe src={src} title={title} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen className="aspect-video w-full rounded-2xl border border-gray-200/80" />
    : <button type="button" onClick={() => setOn(true)} aria-label={`Play ${title} on ${site}`} className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-2xl border border-gray-200/80 bg-gray-100 text-sm text-gray-700 hover:bg-gray-200">
        <Play size={36} weight="fill" /><span className="font-medium">{title}</span><span className="text-xs text-gray-500">Play on {site}</span>
      </button>;
}
