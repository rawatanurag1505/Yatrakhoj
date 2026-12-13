import { Plus } from "@phosphor-icons/react/dist/ssr";
import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import Link from "next/link";
import { redirect } from "next/navigation";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { parseBoundary } from "@/lib/boundary";
import { isStale } from "@/lib/destination";
import { slugify } from "@/lib/places";
import { db } from "@/lib/db";
import BoundaryMap from "@/components/BoundaryMap";
import Act from "../Act";
export const dynamic = "force-dynamic";

const back = (msg: string): never => redirect(`/admin/destinations?msg=${encodeURIComponent(msg)}`);

// MAP-09: boundary outline for a destination's map
async function save(fd: FormData) {
  "use server";
  const admin = await requireAdmin("destinations"), d = await db.destination.findUnique({ where: { id: Number(fd.get("id")) } });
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
  const admin = await requireAdmin("destinations"), id = Number(fd.get("id")), why = reason(fd);
  if (!why) return;
  await db.destination.update({ where: { id }, data: { boundary: null, boundarySource: null } });
  await audit(admin.id, "destination.boundary.remove", `destination:${id}`, why);
  back("Boundary removed.");
}

// DEST-11: regions group destinations; localities are areas within one
async function addRegion(fd: FormData) {
  "use server";
  const admin = await requireAdmin("destinations"), name = String(fd.get("name") ?? "").trim().slice(0, 80), slug = slugify(name);
  if (!slug) back("Give the region a name.");
  if (await db.region.findUnique({ where: { slug } })) back(`There is already a region called ${name}.`);
  const r = await db.region.create({ data: { name, slug, nameHi: String(fd.get("nameHi") ?? "").trim().slice(0, 80) || null } });
  await audit(admin.id, "region.create", `region:${r.id}`, name);
  back(`Region ${name} added.`);
}

async function setRegion(fd: FormData) {
  "use server";
  const admin = await requireAdmin("destinations"), id = Number(fd.get("id")), regionId = Number(fd.get("regionId")) || null;
  if (regionId && !(await db.region.findUnique({ where: { id: regionId } }))) return;
  const d = await db.destination.update({ where: { id }, data: { regionId } });
  await audit(admin.id, "destination.region", `destination:${id}`, regionId ? `region:${regionId}` : "none");
  back(`Region saved for ${d.name}.`);
}

async function addLocality(fd: FormData) {
  "use server";
  const admin = await requireAdmin("destinations"), d = await db.destination.findUnique({ where: { id: Number(fd.get("id")) } });
  const name = String(fd.get("name") ?? "").trim().slice(0, 80), slug = slugify(name);
  if (!d) return;
  if (!slug) back("Give the locality a name.");
  if (await db.locality.findUnique({ where: { destinationId_slug: { destinationId: d.id, slug } } })) back(`${d.name} already has ${name}.`);
  const l = await db.locality.create({ data: { destinationId: d.id, name, slug, nameHi: String(fd.get("nameHi") ?? "").trim().slice(0, 80) || null } });
  await audit(admin.id, "locality.create", `locality:${l.id}`, `${name} · ${d.name}`);
  back(`${name} added to ${d.name}.`);
}

// listings tagged with it simply lose the tag (onDelete: SetNull)
async function removeLocality(fd: FormData) {
  "use server";
  const admin = await requireAdmin("destinations"), id = Number(fd.get("id")), why = reason(fd);
  if (!why) return;
  const l = await db.locality.delete({ where: { id } });
  await audit(admin.id, "locality.remove", `locality:${id}`, `${l.name} · ${why}`);
  back(`${l.name} removed.`);
}

// DEST-08: a new destination starts with its name, coordinates and overview; the guide content is filled in on its own page
async function create(fd: FormData) {
  "use server";
  const admin = await requireAdmin("destinations"), name = String(fd.get("name") ?? "").trim().slice(0, 80), slug = slugify(name);
  const lat = Number(fd.get("lat")), lng = Number(fd.get("lng")), overview = String(fd.get("overview") ?? "").trim().slice(0, 1500);
  if (!slug || !overview || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180) || fd.get("lat") === "" || fd.get("lng") === "") back("Give the destination a name, an overview and coordinates such as 30.52 and 79.15.");
  if (slug === "hi" || (await db.destination.findUnique({ where: { slug } }))) back(`The address /${slug} is already taken.`);
  const d = await db.destination.create({ data: { name, slug, lat, lng, overview, published: false } });
  await audit(admin.id, "destination.create", `destination:${d.id}`, name);
  redirect(`/admin/destinations/${d.id}?msg=${encodeURIComponent("Created as a draft. Add the guide content, then tick Published.")}`);
}

export default async function Destinations({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin("destinations");
  const { msg } = await searchParams;
  const [list, regions] = await Promise.all([db.destination.findMany({ orderBy: { name: "asc" }, include: { localities: { orderBy: { name: "asc" }, include: { _count: { select: { businesses: true } } } } } }), db.region.findMany({ orderBy: { name: "asc" } })]);
  return (
    <main className="space-y-8">
      <PageHeader title="Destinations" sub={<>Regions, localities and boundary outlines for destination maps. Draw one at geojson.io, or export an OpenStreetMap boundary, and paste the GeoJSON. OpenStreetMap data needs the credit “© OpenStreetMap contributors”.</>}>
        <Drawer label="Add region" icon={<Plus size={16} />}>
          <form action={addRegion} className="space-y-4">
        <label className="label">New region<input name="name" required maxLength={80} placeholder="Kedarnath valley" className="input h-9" /></label>
        <label className="label">In Hindi (optional)<input name="nameHi" maxLength={80} className="input h-9" /></label>
        <button className="btn-primary h-9 px-4">Add region</button>
        <p className="hint w-full">Regions: {regions.map((r) => r.name).join(", ") || "none yet"}. A travel alert can target a whole region.</p>
      </form>
        </Drawer>
        <Drawer label="Add destination" primary icon={<Plus size={16} />}>
          <form action={create} className="grid gap-4 sm:grid-cols-2">
        <label className="label">New destination<input name="name" required maxLength={80} placeholder="Gaurikund" className="input h-9" /></label>
        <label className="label">Latitude<input name="lat" required inputMode="decimal" placeholder="30.65" className="input h-9" /></label>
        <label className="label">Longitude<input name="lng" required inputMode="decimal" placeholder="79.02" className="input h-9" /></label>
        <label className="label sm:col-span-2">Overview<textarea name="overview" required rows={2} maxLength={1500} className="w-full px-3 py-2" /></label>
        <div className="sm:col-span-2"><button className="btn-primary h-9 px-4">Add destination</button></div>
      </form>
        </Drawer>
      </PageHeader>
      {msg && <p className="notice">{msg}</p>}
      <ul className="space-y-4">{list.map((d) => (
        <li key={d.id} className="grid gap-4 rounded-[1.25rem] border border-gray-200/80 bg-white p-5 md:grid-cols-[260px_1fr]">
          <div className="aspect-[16/10] overflow-hidden rounded-xl border border-gray-200">
            {d.boundary ? <BoundaryMap name={d.name} lat={d.lat} lng={d.lng} boundary={d.boundary} source={d.boundarySource} /> : <p className="grid size-full place-items-center text-xs text-gray-400">No boundary</p>}
          </div>
          <div className="space-y-2">
            <p><Link href={`/${d.slug}`} className="font-medium hover:underline">{d.name}</Link> <span className="font-mono text-xs text-gray-500">{d.lat}, {d.lng}</span> · <Link href={`/admin/destinations/${d.id}`} className="text-sm font-bold text-pine-800 hover:underline">Edit guide content</Link>{!d.published && <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-bold text-gray-700">Draft</span>}{isStale(d.reviewedAt) && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-xs font-bold text-red-700">Review due</span>}</p>
            <form action={save} className="space-y-2">
              <input type="hidden" name="id" value={d.id} />
              <textarea name="geojson" required aria-label={`${d.name} boundary GeoJSON`} rows={3} placeholder='{"type":"Polygon","coordinates":[[[79.05,30.72],…]]}' className="input w-full py-2 font-mono text-xs" />
              <div className="flex gap-2"><input name="source" required maxLength={120} aria-label="Boundary source" defaultValue={d.boundarySource ?? "© OpenStreetMap contributors"} className="input h-9 flex-1 text-sm" />
                <button className="btn-primary h-9 px-4">{d.boundary ? "Replace" : "Save"}</button></div>
            </form>
            {d.boundary && <Act action={clear} fields={{ id: d.id }} ask="Reason to remove" className="bg-red-700">Remove</Act>}
            <form action={setRegion} className="flex items-center gap-2 text-sm"><input type="hidden" name="id" value={d.id} />
              <label className="flex items-center gap-2">Region<select name="regionId" defaultValue={d.regionId ?? ""} className="input h-9"><option value="">None</option>{regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
              <button className="btn h-9 bg-gray-700 px-3 text-white">Save</button></form>
            <div className="space-y-2 border-t border-gray-100 pt-2 text-sm">
              <p className="font-medium">Localities <span className="font-normal text-gray-500">(villages or areas listings can be tagged with)</span></p>
              {d.localities.map((l) => (
                <div key={l.id} className="flex flex-wrap items-center gap-2"><span>{l.name}{l.nameHi && ` · ${l.nameHi}`} <span className="text-xs text-gray-500">{l._count.businesses} listing(s)</span></span>
                  <Act action={removeLocality} fields={{ id: l.id }} ask="Reason to remove" className="bg-red-700">Remove</Act></div>))}
              <form action={addLocality} className="flex flex-wrap gap-2"><input type="hidden" name="id" value={d.id} />
                <input name="name" required maxLength={80} aria-label="Locality name" placeholder="Gaurikund" className="input h-9" /><input name="nameHi" maxLength={80} aria-label="Locality name in Hindi" placeholder="Hindi (optional)" className="input h-9" />
                <button className="btn h-9 bg-gray-700 px-3 text-white">Add locality</button></form>
            </div>
          </div>
        </li>))}</ul>
    </main>
  );
}
