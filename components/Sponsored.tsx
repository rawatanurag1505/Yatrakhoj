import BusinessCard from "./BusinessCard";
import Track from "./Track";

type Card = Parameters<typeof BusinessCard>[0]["b"];
// FEAT-05 slot block: labelled as sponsored, impressions and clicks counted per slot (FEAT-09)
export default function Sponsored({ list, slot, className = "" }: { list: Card[]; slot: string; className?: string }) {
  if (!list.length) return null;
  return (
    <section aria-label="Sponsored listings" className={`space-y-3 ${className}`}>
      <Track events={[{ type: "placement_impression", businessIds: list.map((b) => b.id), props: { slot } }]} />
      <p className="eyebrow">Sponsored</p>
      <div className={`grid gap-5 sm:grid-cols-2 ${list.length > 3 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>{list.map((b, i) => <BusinessCard key={b.id} b={b} i={i} slot={slot} />)}</div>
    </section>
  );
}
