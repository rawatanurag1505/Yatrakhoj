"use client";
import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { Crosshair } from "@phosphor-icons/react";

const GARHWAL: [number, number] = [30.45, 79.2];
const parse = (s: string): [number, number] | null => { const m = /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(s); return m ? [Number(m[1]), Number(m[2])] : null; };

// MAP-02: the exact pin. The text box is the value that is sent (and works by keyboard); the map only fills it in, and only
// when someone clicks, drags or uses their location, so a listing never gets a made-up pin.
// centres: follows the form's destination select. ponytail: no address autocomplete, that needs a paid geocoding service.
export default function PinPicker({ value = "", centre = GARHWAL, centres }: { value?: string; centre?: [number, number]; centres?: Record<string, [number, number]> }) {
  const input = useRef<HTMLInputElement>(null), box = useRef<HTMLDivElement>(null), move = useRef<(at: [number, number]) => void>(() => {});
  const [msg, setMsg] = useState("");
  const set = (lat: number, lng: number) => {
    input.current!.value = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    input.current!.dispatchEvent(new Event("input", { bubbles: true })); // so a saved draft keeps it
  };

  useEffect(() => {
    let map: import("leaflet").Map | undefined, gone = false, off = () => {};
    import("leaflet").then((L) => {
      if (gone) return;
      const start = parse(input.current!.value);
      const m = (map = L.map(box.current!, { scrollWheelZoom: false }).setView(start ?? centre, start ? 15 : centres ? 8 : 12));
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap contributors" }).addTo(m);
      const icon = L.divIcon({ className: "", iconSize: [22, 22], iconAnchor: [11, 11], html: '<span style="display:block;width:22px;height:22px;border-radius:50%;background:#f28c28;border:3px solid #123b5d"></span>' });
      let marker: import("leaflet").Marker | undefined;
      move.current = (at) => {
        if (marker) return void marker.setLatLng(at);
        marker = L.marker(at, { icon, draggable: true, keyboard: false }).addTo(m);
        marker.on("dragend", () => { const p = marker!.getLatLng(); set(p.lat, p.lng); });
      };
      if (start) move.current(start);
      m.on("click", (e) => { move.current([e.latlng.lat, e.latlng.lng]); set(e.latlng.lat, e.latlng.lng); });
      const select = centres && box.current!.closest("form")?.querySelector<HTMLSelectElement>('select[name="destination"]');
      if (select) {
        const follow = () => { const c = centres![select.value]; if (c && !parse(input.current!.value)) m.setView(c, 12); };
        select.addEventListener("change", follow);
        off = () => select.removeEventListener("change", follow);
        follow();
      }
    });
    return () => { gone = true; off(); map?.remove(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input ref={input} name="pin" defaultValue={value} placeholder="30.4833, 79.0833" aria-label="Latitude, longitude" className="input h-10 w-56 font-mono"
          onChange={(e) => { const at = parse(e.target.value); if (at) move.current(at); }} />
        <button type="button" className="btn-ghost h-10 px-3 text-sm" onClick={() => {
          setMsg("Finding you…");
          navigator.geolocation.getCurrentPosition(
            (p) => { const at: [number, number] = [p.coords.latitude, p.coords.longitude]; move.current(at); set(...at); setMsg(`Accurate to about ${Math.round(p.coords.accuracy)} m. Drag the pin if it is off.`); },
            () => setMsg("Couldn't get your location. Allow location access, or tap the map."),
            { enableHighAccuracy: true, timeout: 15000 },
          );
        }}><Crosshair size={16} />Use my current location</button>
        <span role="status" className="text-xs text-gray-500">{msg}</span>
      </div>
      <div ref={box} className="isolate h-64 w-full overflow-hidden rounded-2xl border border-gray-300" role="region" aria-label="Map: tap or drag to set the pin" />
      <p className="hint">Tap the map where your business is, then drag the pin to adjust.</p>
    </div>
  );
}
