import { waHi, waKey, type Lang } from "./i18n";
export type Field = { name: string; label: string; type?: string };
const stay: Field[] = [{ name: "checkin", label: "Check-in", type: "date" }, { name: "checkout", label: "Check-out", type: "date" }, { name: "guests", label: "Guests", type: "number" }, { name: "room", label: "Room" }];
const taxi: Field[] = [{ name: "pickup", label: "Pickup" }, { name: "drop", label: "Drop" }, { name: "date", label: "Date", type: "date" }, { name: "passengers", label: "Passengers", type: "number" }];
const trip: Field[] = [{ name: "date", label: "Start date", type: "date" }, { name: "groupSize", label: "Group size", type: "number" }, { name: "package", label: "Package" }];
export const fieldsFor = (group: string): Field[] => (group === "Stay" ? stay : group === "Transport" ? taxi : group === "Travel" ? trip : [{ name: "requirement", label: "Requirement" }]);

export function waUrl(biz: { name: string; whatsapp: string }, p: { name: string; ref: string; details: Record<string, string>; lang?: Lang }) {
  const l = p.lang ?? "en", hi = l === "hi";
  const lines = Object.entries(p.details).filter(([, v]) => v).map(([k, v]) => `${waKey(l, k)}: ${v}`);
  const msg = `${hi ? waHi.hello(biz.name) : `Hi ${biz.name}, I found you on YatraKhoj.`}\n${lines.join("\n")}\n${hi ? waHi.name : "Name"}: ${p.name}\n${hi ? waHi.ref : "Ref"}: ${p.ref}`;
  return `https://wa.me/${biz.whatsapp}?text=${encodeURIComponent(msg)}`;
}

// ranking: rating plus a capped plan boost so good free listings still surface (SRCH-13)
const boost: Record<string, number> = { free: 0, starter: 0.2, growth: 0.4, business: 0.6, premium: 0.8 };
export const score = (b: { rating: number; plan: string }) => b.rating + (boost[b.plan] ?? 0);

// SEO-07: destination+category pages with fewer listings are thin: noindex and left out of the sitemap
export const MIN_INDEXABLE = 3;
