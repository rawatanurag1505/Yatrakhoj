import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { setLocality } from "@/lib/places";
import { owned } from "./Social";

// DEST-11: owner (or admin) tags the listing with a village/area inside its destination; setLocality checks it belongs there
async function save(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid"));
  if (!(await owned(bid))) return;
  const ok = await setLocality(bid, Number(fd.get("localityId")) || null);
  redirect(`/dashboard/${bid}?s=profile&msg=${ok ? "Locality saved." : "Pick a locality from the list."}#locality`);
}

export default async function Locality({ b }: { b: { id: number; destinationId: number; localityId: number | null } }) {
  const list = await db.locality.findMany({ where: { destinationId: b.destinationId }, orderBy: { name: "asc" } });
  if (!list.length) return null; // nothing to choose until an admin adds localities for this destination
  return (
    <section id="locality" className="scroll-mt-24 space-y-2">
      <h2 className="text-xl font-semibold tracking-tight">Locality</h2>
      <form action={save} className="flex flex-wrap items-center gap-2 rounded-2xl border border-gray-200/80 bg-white p-4 text-sm">
        <input type="hidden" name="bid" value={b.id} />
        <select name="localityId" defaultValue={b.localityId ?? ""} aria-label="Locality" className="input h-10"><option value="">Not set</option>{list.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
        <button className="btn-primary h-10 px-4">Save</button>
        <p className="hint w-full">Travellers can filter by locality and find you by searching for it.</p>
      </form>
    </section>
  );
}
