"use client";
import { useEffect } from "react";
import type { In } from "@/lib/analytics";
import { stripHi } from "@/lib/langurl";

// utm_source wins; otherwise classify the referrer. Also used as the enquiry's lead source.
export function trafficSource() {
  const utm = new URLSearchParams(location.search).get("utm_source");
  if (utm) return utm.slice(0, 40);
  if (!document.referrer) return "direct";
  const r = new URL(document.referrer);
  if (r.host !== location.host) return "external";
  const path = stripHi(r.pathname); // /hi/search counts like /search
  if (path.startsWith("/search")) return "search";
  return path === "/" || /^\/(business|dashboard|admin|sales|login|register|claim|invoice)(\/|$)/.test(path) ? "internal" : "destination";
}

export const track = (events: In[]) =>
  fetch("/api/events", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ events }), keepalive: true }).catch(() => {});

// <Track events={...} /> sends page-level events once on mount. The same component, mounted in the layout without
// events, records clicks on any element marked data-track="call_click" data-bid="12", so server pages need no JS of their own.
export default function Track({ events }: { events?: In[] }) {
  useEffect(() => {
    if (events?.length) track(events.map((e) => ({ ...e, source: e.source ?? trafficSource() })));
    if (events) return;
    const onClick = (ev: MouseEvent) => {
      const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-track]");
      if (el) track([{ type: el.dataset.track!, businessId: Number(el.dataset.bid) || undefined, props: { page: stripHi(location.pathname).split("/")[1] || "home", ...(el.dataset.slot && { slot: el.dataset.slot }) } }]);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- page events fire once per mount
  return null;
}
