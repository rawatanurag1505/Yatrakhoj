"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";

type Pin = { slug: string; name: string; lat: number; lng: number; note: string; kind: string };
// SRCH-12: results on a map, loaded only when asked for (the tiles and library cost nothing until then). Moving the map offers "Search this area",
// which reloads the search with the visible bounds in the URL.
export default function ResultsMap({ pins: all, bbox, centre, labels }: { pins: Pin[]; bbox: string; centre: { lat: number; lng: number }; labels: { show: string; hide: string; area: string; shown: string } }) {
  const [open, setOpen] = useState(false), [moved, setMoved] = useState(false), el = useRef<HTMLDivElement>(null), map = useRef<import("leaflet").Map | null>(null);
  // MAP-05: switch categories on the map off and on
  const [off, setOff] = useState<string[]>([]), kinds = [...new Set(all.map((p) => p.kind))].sort();
  const pins = useMemo(() => all.filter((p) => !off.includes(p.kind)), [all, off]);
  useEffect(() => {
    if (!open || !el.current) return;
    let dead = false;
    import("leaflet").then((L) => {
      if (dead || !el.current) return;
      const m = L.map(el.current, { scrollWheelZoom: false }).setView([centre.lat, centre.lng], 10);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap contributors" }).addTo(m);
      const pts = pins.map((p) => {
        const a = document.createElement("a"); a.href = `/business/${p.slug}`; a.textContent = p.name; a.style.fontWeight = "700";
        const box = document.createElement("div"); box.append(a, document.createElement("br"), p.note);
        return L.circleMarker([p.lat, p.lng], { radius: 8, color: "#123b5d", weight: 2, fillColor: "#f28c28", fillOpacity: 0.9 }).bindPopup(box).addTo(m);
      });
      if (bbox) { const [s, w, n, e] = bbox.split(",").map(Number); m.fitBounds([[s, w], [n, e]]); }
      else if (pts.length) m.fitBounds(L.featureGroup(pts).getBounds().pad(0.2), { maxZoom: 13 });
      m.once("movestart", () => setMoved(true)); // fitBounds above has already run, so only the visitor's own move counts
      map.current = m;
    });
    return () => { dead = true; map.current?.remove(); map.current = null; setMoved(false); };
  }, [open, pins, bbox, centre.lat, centre.lng]);
  const area = () => {
    const b = map.current!.getBounds(), p = new URLSearchParams(location.search);
    p.set("bbox", [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map((x) => x.toFixed(3)).join(","));
    location.assign(`${location.pathname}?${p}`);
  };
  return (
    <div className="space-y-3">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="btn-ghost h-10 px-4">{open ? labels.hide : labels.show}</button>
      {open && (
        <div className="relative">
          {kinds.length > 1 && <fieldset className="mb-2 flex flex-wrap gap-2"><legend className="sr-only">Show on the map</legend>{kinds.map((k) => (
            <label key={k} className="chip h-9 cursor-pointer gap-1.5"><input type="checkbox" checked={!off.includes(k)} onChange={() => setOff((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]))} />{k}</label>))}</fieldset>}
          <div ref={el} className="z-0 h-[420px] w-full overflow-hidden rounded-[1.125rem] border border-gray-200" role="region" aria-label="Map of results" />
          {moved && <button type="button" onClick={area} className="btn-primary absolute top-3 left-1/2 z-[1000] h-10 -translate-x-1/2 px-4 shadow-lg">{labels.area}</button>}
          <p className="mt-2 text-xs text-gray-500">{labels.shown}</p>
        </div>
      )}
    </div>
  );
}
