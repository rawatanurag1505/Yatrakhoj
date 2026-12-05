import Link from "next/link";
import { redirect } from "next/navigation";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { parseBoundary } from "@/lib/boundary";
import { db } from "@/lib/db";
import BoundaryMap from "@/components/BoundaryMap";
import Act from "../Act";
export const dynamic = "force-dynamic";

const back = (msg: string): never => redirect(`/admin/destinations?msg=${encodeURIComponent(msg)}`);

// MAP-09: boundary outline for a destination's map
async function save(fd: FormData) {
  "use server";
  const admin = await requireAdmin(), d = await db.destination.findUnique({ where: { id: Number(fd.get("id")) } });
  const source = String(fd.get("source") ?? "").trim().slice(0, 120);
  if (!d) return;
  if (!source) back("Add the source credit, e.g. “© OpenStreetMap contributors”.");
  const rings = parseBoundary(String(fd.get("geojson") ?? ""), d);
  if (typeof rings === "string") back(`${d.name}: ${rings}`);
  await db.destination.update({ where: { id: d.id }, data: { boundary: JSON.stringify(rings), boundarySource: source } });
  await audit(admin.id, "destination.boundary", `destination:${d.id}`, `${(rings as unknown[]).length} ring(s) · ${source}`);
  back(`Boundary saved for ${d.name}.`);
}

async function clear(fd: FormData) {
  "use server";
  const admin = await requireAdmin(), id = Number(fd.get("id")), why = reason(fd);
  if (!why) return;
  await db.destination.update({ where: { id }, data: { boundary: null, boundarySource: null } });
  await audit(admin.id, "destination.boundary.remove", `destination:${id}`, why);
  back("Boundary removed.");
}

export default async function Destinations({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams, list = await db.destination.findMany({ orderBy: { name: "asc" } });
  return (
    <main className="space-y-8">
      <div><h1 className="text-2xl font-semibold tracking-tight">Destinations</h1>
        <p className="text-sm text-gray-600">Boundary outlines for destination maps. Draw one at geojson.io, or export an OpenStreetMap boundary, and paste the GeoJSON. OpenStreetMap data needs the credit “© OpenStreetMap contributors”.</p></div>
      {msg && <p className="notice">{msg}</p>}
      <ul className="space-y-4">{list.map((d) => (
        <li key={d.id} className="grid gap-4 rounded-[1.25rem] border border-gray-200/80 bg-white p-5 md:grid-cols-[260px_1fr]">
          <div className="aspect-[16/10] overflow-hidden rounded-xl border border-gray-200">
            {d.boundary ? <BoundaryMap name={d.name} lat={d.lat} lng={d.lng} boundary={d.boundary} source={d.boundarySource} /> : <p className="grid size-full place-items-center text-xs text-gray-400">No boundary</p>}
          </div>
          <div className="space-y-2">
            <p><Link href={`/${d.slug}`} className="font-medium hover:underline">{d.name}</Link> <span className="font-mono text-xs text-gray-500">{d.lat}, {d.lng}</span></p>
            <form action={save} className="space-y-2">
              <input type="hidden" name="id" value={d.id} />
              <textarea name="geojson" required rows={3} placeholder='{"type":"Polygon","coordinates":[[[79.05,30.72],…]]}' className="input w-full py-2 font-mono text-xs" />
              <div className="flex gap-2"><input name="source" required maxLength={120} defaultValue={d.boundarySource ?? "© OpenStreetMap contributors"} className="input h-9 flex-1 text-sm" />
                <button className="btn-primary h-9 px-4">{d.boundary ? "Replace" : "Save"}</button></div>
            </form>
            {d.boundary && <Act action={clear} fields={{ id: d.id }} ask="Reason to remove" className="bg-red-700">Remove</Act>}
          </div>
        </li>))}</ul>
    </main>
  );
}
