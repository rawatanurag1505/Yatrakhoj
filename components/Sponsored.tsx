import BusinessCard from "./BusinessCard";
import BusinessRow from "./BusinessRow";
import Track from "./Track";

type Card = Parameters<typeof BusinessCard>[0]["b"];
// FEAT-05 slot block: labelled as sponsored, impressions and clicks counted per slot (FEAT-09)
// `view` is for the search results column: "rows" lists them, "cards" uses the narrower grid beside the filters
export default function Sponsored({ list, slot, className = "", view, note }: { list: Card[]; slot: string; className?: string; view?: "rows" | "cards"; note?: (b: Card) => React.ReactNode }) {
  if (!list.length) return null;
  return (
    <section aria-label="Sponsored listings" className={`space-y-3 ${className}`}>
      <Track events={[{ type: "placement_impression", businessIds: list.map((b) => b.id), props: { slot } }]} />
      <p className="eyebrow">Sponsored</p>
      {view === "rows"
        ? <div className="divide-y divide-gray-200">{list.map((b, i) => <BusinessRow key={b.id} b={b} i={i} slot={slot} note={note?.(b)} />)}</div>
        : <div className={view ? "grid gap-5 grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))]" : `grid gap-5 sm:grid-cols-2 ${list.length > 3 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>{list.map((b, i) => <div key={b.id}><BusinessCard b={b} i={i} slot={slot} />{note?.(b) && <p className="px-1 pt-1.5 text-xs">{note(b)}</p>}</div>)}</div>}
    </section>
  );
}
