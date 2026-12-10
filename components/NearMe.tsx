"use client";
import { useState } from "react";
import { Crosshair } from "@phosphor-icons/react";

// SRCH-11: asks the browser for the visitor's position, then reloads the search sorted by distance. The position is rounded to about 1 km
// and lives only in this URL. Without permission the visitor can still pick a destination and sort from its centre.
export default function NearMe({ label, denied }: { label: string; denied: string }) {
  const [msg, setMsg] = useState("");
  const go = () => {
    if (!navigator.geolocation) return setMsg(denied);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const p = new URLSearchParams(location.search);
      p.set("near", `${coords.latitude.toFixed(2)},${coords.longitude.toFixed(2)}`); p.set("sort", "distance"); if (!p.get("radius")) p.set("radius", "25"); p.delete("bbox");
      location.assign(`${location.pathname}?${p}`);
    }, () => setMsg(denied), { timeout: 10_000 });
  };
  return <span className="inline-flex flex-col gap-1"><button type="button" onClick={go} className="btn-ghost h-10 px-4"><Crosshair size={16} />{label}</button>{msg && <span role="status" className="text-xs text-gray-500">{msg}</span>}</span>;
}
