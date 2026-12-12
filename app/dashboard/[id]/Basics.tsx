import { redirect } from "next/navigation";
import { audit } from "@/lib/admin";
import { basicsFromForm, dismissChange, FIELDS, parseFields, proposeChange } from "@/lib/changes";
import { db } from "@/lib/db";
import { owned } from "./Social";

const back = (bid: number, msg: string): never => redirect(`/dashboard/${bid}?s=profile&msg=${encodeURIComponent(msg)}#basics`);

// Owner (or admin) only. Rules live in lib/changes.ts: a live listing queues these edits for admin approval (DASH-05).
async function save(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid")), u = await owned(bid), b = u && (await db.business.findUnique({ where: { id: bid } }));
  if (!b) return;
  const p = await basicsFromForm((k) => String(fd.get(k) ?? "").trim());
  if (typeof p === "string") return back(bid, p);
  const r = await proposeChange(b, p, u!.isAdmin);
  if (r !== "same") await audit(u!.id, r === "queued" ? "business.change_request" : "business.edit", `business:${bid}`);
  back(bid, r === "queued" ? "Sent to our team. The listing shows the old details until they approve." : r === "applied" ? "Saved." : "Nothing changed.");
}

async function dismiss(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid"));
  if (await owned(bid)) await dismissChange(bid);
  back(bid, "Dismissed.");
}

const LABEL: Record<string, string> = { name: "Name", categoryId: "Category", phone: "Phone", whatsapp: "WhatsApp", address: "Address", lat: "Latitude", lng: "Longitude" };

export default async function Basics({ b }: { b: { id: number; name: string; categoryId: number; phone: string; whatsapp: string; address: string } }) {
  const [cats, change] = await Promise.all([db.category.findMany({ where: { OR: [{ active: true }, { id: b.categoryId }] }, orderBy: { name: "asc" } }), db.businessChange.findUnique({ where: { businessId: b.id } })]);
  const names = change ? FIELDS.filter((k) => k in parseFields(change.fields)).map((k) => LABEL[k]) : [];
  return (
    <section id="basics" className="scroll-mt-24 space-y-2">
      <h2 className="text-xl font-semibold tracking-tight">Business details</h2>
      {change?.status === "pending" && <p role="status" className="notice">Waiting for approval: {names.join(", ")}. Travellers still see the old details.</p>}
      {change?.status === "rejected" && (
        <form action={dismiss} className="notice flex flex-wrap items-center justify-between gap-2"><input type="hidden" name="bid" value={b.id} />
          <span role="status">Our team didn&apos;t approve your last change: {change.reason || "no reason given"}.</span><button className="btn h-8 bg-gray-700 px-3 text-white">Dismiss</button></form>)}
      <form action={save} className="grid gap-4 rounded-[1.25rem] border border-gray-200/80 bg-white p-5 text-sm sm:grid-cols-2">
        <input type="hidden" name="bid" value={b.id} />
        <div className="field"><label htmlFor="bs-name" className="label">Business name</label><input id="bs-name" name="name" required maxLength={100} defaultValue={b.name} className="input h-10" /></div>
        <div className="field"><label htmlFor="bs-cat" className="label">Category</label><select id="bs-cat" name="category" defaultValue={b.categoryId} className="input h-10">{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div className="field"><label htmlFor="bs-phone" className="label">Phone</label><input id="bs-phone" name="phone" required pattern="[0-9]{10}" inputMode="numeric" defaultValue={b.phone.replace(/^\+91/, "")} className="input h-10 font-mono" /></div>
        <div className="field"><label htmlFor="bs-wa" className="label">WhatsApp</label><input id="bs-wa" name="whatsapp" required pattern="[0-9]{10}" inputMode="numeric" defaultValue={b.whatsapp.replace(/^91/, "")} className="input h-10 font-mono" /></div>
        <div className="field sm:col-span-2"><label htmlFor="bs-addr" className="label">Address</label><input id="bs-addr" name="address" required maxLength={200} defaultValue={b.address} className="input h-10" /></div>
        <p className="hint sm:col-span-2">Changes to these (and to your map pin) are checked by our team before travellers see them, so your listing can&apos;t be changed by mistake or by someone else.</p>
        <div className="sm:col-span-2"><button className="btn-primary h-10 px-5">Save</button></div>
      </form>
    </section>
  );
}
