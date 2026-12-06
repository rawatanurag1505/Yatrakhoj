import Link from "@/components/L";
import { BookmarkSimple } from "@phosphor-icons/react/dist/ssr";
import { saveToTrip } from "@/app/trips/actions";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/session";

// TRV-07: "Save to a trip" on business and destination pages. Signed-out travellers are sent to sign in and come back here.
export default async function SaveToTrip({ kind, refId, back }: { kind: "business" | "destination"; refId: number; back: string }) {
  const u = await currentUser();
  if (!u) return <Link href={`/login?next=${encodeURIComponent(back)}`} className="btn-ghost h-9 w-fit px-4"><BookmarkSimple size={16} />Save to a trip</Link>;
  const trips = await db.trip.findMany({ where: { userId: u.id }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, items: { where: { kind, refId }, select: { id: true } } } });
  const saved = trips.filter((t) => t.items.length);
  return (
    <details className="w-full max-w-sm">
      <summary className="btn-ghost h-9 w-fit cursor-pointer list-none px-4 [&::-webkit-details-marker]:hidden"><BookmarkSimple size={16} weight={saved.length ? "fill" : "regular"} />{saved.length ? `Saved in ${saved.map((t) => t.name).join(", ")}` : "Save to a trip"}</summary>
      <form action={saveToTrip} className="panel mt-2 grid gap-3 p-4">
        <input type="hidden" name="kind" value={kind} /><input type="hidden" name="refId" value={refId} /><input type="hidden" name="back" value={back} />
        {trips.length > 0 && <div className="field"><label htmlFor={`trip-${kind}-${refId}`} className="label">Trip</label>
          <select id={`trip-${kind}-${refId}`} name="tripId" className="input"><option value="">New trip…</option>{trips.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>}
        <div className="field"><label htmlFor={`name-${kind}-${refId}`} className="label">New trip name</label>
          <input id={`name-${kind}-${refId}`} name="name" maxLength={60} placeholder="Chopta - Dec 2026" className="input" />
          <p className="hint">{trips.length ? "Only used when “New trip…” is selected." : "Name your first trip to save this to it."}</p></div>
        <button className="btn-primary h-10 w-fit">Save</button>
      </form>
    </details>
  );
}
