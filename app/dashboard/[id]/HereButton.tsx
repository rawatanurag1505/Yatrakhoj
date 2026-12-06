"use client";
import { useState } from "react";
import { Crosshair } from "@phosphor-icons/react";

// Fills the pin field with the phone's location: the owner is usually standing at the business
export default function HereButton({ target }: { target: string }) {
  const [msg, setMsg] = useState("");
  return (
    <span className="flex items-center gap-2">
      <button type="button" className="btn-ghost h-10 px-3 text-sm" onClick={() => {
        setMsg("Finding you…");
        navigator.geolocation.getCurrentPosition(
          (p) => { (document.getElementById(target) as HTMLInputElement).value = `${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}`; setMsg(`Accurate to about ${Math.round(p.coords.accuracy)} m. Save to keep it.`); },
          () => setMsg("Couldn't get your location. Allow location access, or type the coordinates."),
          { enableHighAccuracy: true, timeout: 15000 },
        );
      }}><Crosshair size={16} />Use my current location</button>
      <span role="status" className="text-xs text-gray-500">{msg}</span>
    </span>
  );
}
