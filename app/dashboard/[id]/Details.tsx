import { redirect } from "next/navigation";
import { attrFields, parseAttrs, PRICE_UNIT } from "@/lib/attributes";
import { saveDetails } from "@/lib/details";
import HereButton from "./HereButton";
import { owned } from "./Social";

// Owner (or admin), like Locality. The rules live in lib/details.ts so the app API shares them.
async function save(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid"));
  if (!(await owned(bid))) return;
  const r = await saveDetails(bid, (k) => String(fd.get(k) ?? "").trim(), (k) => fd.getAll(k).map(String));
  redirect(`/dashboard/${bid}?s=profile&msg=${encodeURIComponent(r.message)}#details`);
}

export default function Details({ b }: { b: { id: number; nameHi: string | null; descriptionHi: string | null; priceFrom: number | null; priceTo: number | null; lat: number | null; lng: number | null; attrs: string; category: { groupName: string } } }) {
  const group = b.category.groupName, a = parseAttrs(b.attrs);
  const has = (k: string, v: string) => Array.isArray(a[k]) && (a[k] as string[]).includes(v);
  return (
    <section id="details" className="scroll-mt-24 space-y-2">
      <h2 className="text-xl font-semibold tracking-tight">Listing details</h2>
      <form action={save} className="space-y-6 rounded-[1.25rem] border border-gray-200/80 bg-white p-5 text-sm">
        <input type="hidden" name="bid" value={b.id} />
        <fieldset className="space-y-2"><legend className="font-medium">Price {PRICE_UNIT[group] && <span className="font-normal text-gray-500">({PRICE_UNIT[group]})</span>}</legend>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">From ₹<input name="priceFrom" type="number" min={1} step={1} defaultValue={b.priceFrom ?? ""} className="input h-10 w-32" /></label>
            <label className="flex items-center gap-2">up to ₹<input name="priceTo" type="number" min={1} step={1} defaultValue={b.priceTo ?? ""} placeholder="optional" className="input h-10 w-32" /></label>
          </div></fieldset>
        <fieldset className="space-y-2"><legend className="font-medium">Exact location</legend>
          <div className="flex flex-wrap items-center gap-2">
            <input id="pin" name="pin" defaultValue={b.lat != null ? `${b.lat}, ${b.lng}` : ""} placeholder="30.4833, 79.0833" aria-label="Latitude, longitude" className="input h-10 w-56 font-mono" />
            <HereButton target="pin" />
          </div>
          <p className="hint">Used for the Directions button and to show how far you are. Stand at your business and tap the button, or paste coordinates from a maps app.</p></fieldset>
        {attrFields(group).map((f) => (
          <fieldset key={f.key} className="space-y-2"><legend className="font-medium">{f.label}</legend>
            {f.kind === "multi" ? <div className="flex flex-wrap gap-2">{f.options.map((o) => (
              <label key={o} className="chip h-9 cursor-pointer gap-1.5 has-[:checked]:border-pine-700 has-[:checked]:bg-pine-50"><input type="checkbox" name={`a_${f.key}`} value={o} defaultChecked={has(f.key, o)} />{o}</label>))}</div>
            : f.kind === "one" ? <select name={`a_${f.key}`} defaultValue={String(a[f.key] ?? "")} aria-label={f.label} className="input h-10"><option value="">Not set</option>{f.options.map((o) => <option key={o}>{o}</option>)}</select>
            : f.kind === "time" ? <input type="time" name={`a_${f.key}`} defaultValue={String(a[f.key] ?? "")} aria-label={f.label} className="input h-10 w-36" />
            : f.kind === "number" ? <label className="flex items-center gap-2">{f.unit === "₹" && "₹"}<input type="number" name={`a_${f.key}`} min={0} max={f.max} step="any" defaultValue={String(a[f.key] ?? "")} aria-label={f.label} className="input h-10 w-28" />{f.unit !== "₹" && f.unit}</label>
            : <><textarea name={`a_${f.key}`} rows={3} defaultValue={Array.isArray(a[f.key]) ? (a[f.key] as string[]).join("\n") : ""} aria-label={f.label} className="w-full px-3 py-2" /><p className="hint">{f.hint}</p></>}
          </fieldset>
        ))}
        <fieldset className="space-y-2"><legend className="font-medium">In Hindi <span className="font-normal text-gray-500">(optional)</span></legend>
          <input name="nameHi" lang="hi" maxLength={100} defaultValue={b.nameHi ?? ""} placeholder="व्यवसाय का नाम" aria-label="Business name in Hindi" className="input h-10 w-full" />
          <textarea name="descriptionHi" lang="hi" rows={3} maxLength={2000} defaultValue={b.descriptionHi ?? ""} placeholder="विवरण" aria-label="Description in Hindi" className="w-full px-3 py-2" />
          <p className="hint">Shown to travellers who switch the site to हिन्दी. Leave empty to show your English.</p></fieldset>
        <button className="btn-primary h-10 px-5">Save details</button>
      </form>
    </section>
  );
}
