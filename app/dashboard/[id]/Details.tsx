import { redirect } from "next/navigation";
import { attrFields, parseAttrs, PRICE_UNIT } from "@/lib/attributes";
import { choices } from "@/lib/choices";
import { saveDetails } from "@/lib/details";
import { MONTHS } from "@/lib/closure";
import { MAX_ALSO } from "@/lib/details";
import { planLimits } from "@/lib/limits";
import { rows } from "@/lib/destination";
import { currentUser } from "@/lib/session";
import { DAYS, DAY_NAME, parseHours } from "@/lib/hours";
import PinPicker from "@/components/PinPicker";
import { owned } from "./Social";

// Owner (or admin), like Locality. The rules live in lib/details.ts.
async function save(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid"));
  if (!(await owned(bid))) return;
  const r = await saveDetails(bid, (k) => String(fd.get(k) ?? "").trim(), (k) => fd.getAll(k).map(String), !!(await currentUser())?.isAdmin);
  redirect(`/dashboard/${bid}?s=profile&msg=${encodeURIComponent(r.message)}#details`);
}

export default async function Details({ b, dests }: { b: { id: number; nameHi: string | null; descriptionHi: string | null; priceFrom: number | null; priceTo: number | null; lat: number | null; lng: number | null; attrs: string; hours: string; calls: string; category: { groupName: string }; alsoIn: { id: number }[]; plan: string; closedMonths: string; tempClosed: boolean; faqs: string; hiddenPlaces: string; destination: { places: string; lat: number; lng: number } }; dests: { id: number; name: string }[] }) {
  const custom = await choices(), faqMax = (await planLimits(b.plan)).faqs;
  const group = b.category.groupName, a = parseAttrs(b.attrs), hrs = parseHours(b.hours) ?? {};
  const has = (k: string, v: string) => Array.isArray(a[k]) && (a[k] as string[]).includes(v);
  const calls = b.calls === "none" ? "none" : b.calls ? "between" : "any", [from, to] = calls === "between" ? b.calls.split("-") : ["09:00", "20:00"];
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
        <fieldset className="space-y-2"><legend className="font-medium">How travellers can contact you</legend>
          <label className="flex items-center gap-2"><input type="radio" name="calls" value="any" defaultChecked={calls === "any"} className="size-4" />WhatsApp and phone calls, any time</label>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <label className="flex items-center gap-2"><input type="radio" name="calls" value="between" defaultChecked={calls === "between"} className="size-4" />WhatsApp, and phone calls only between</label>
            <input type="time" name="call_from" defaultValue={from} aria-label="Calls from" className="input h-9 w-32" />
            <span className="text-gray-500">and</span>
            <input type="time" name="call_to" defaultValue={to} aria-label="Calls until" className="input h-9 w-32" /></div>
          <label className="flex items-center gap-2"><input type="radio" name="calls" value="none" defaultChecked={calls === "none"} className="size-4" />WhatsApp only, no phone calls</label>
          <p className="hint">Calling hours are India time and shown beside your Call button. “WhatsApp only” hides the button and your phone number; travellers still see your WhatsApp number when they enquire. Our team may still call you.</p></fieldset>
        <fieldset className="space-y-2"><legend className="font-medium">Exact location</legend>
          <PinPicker value={b.lat != null ? `${b.lat}, ${b.lng}` : ""} centre={[b.destination.lat, b.destination.lng]} />
          <p className="hint">Used for the Directions button and to show how far you are. </p></fieldset>
        {dests.length > 0 && <fieldset className="space-y-2"><legend className="font-medium">Also serves</legend>
          <div className="flex flex-wrap gap-2">{dests.map((d) => (
            <label key={d.id} className="chip h-9 cursor-pointer gap-1.5 has-[:checked]:border-pine-700 has-[:checked]:bg-pine-50"><input type="checkbox" name="also" value={d.id} defaultChecked={b.alsoIn.some((x) => x.id === d.id)} />{d.name}</label>))}</div>
          <p className="hint">Up to {MAX_ALSO} other destinations where travellers can find you, such as a taxi that runs between towns.</p></fieldset>}
        <fieldset className="space-y-2"><legend className="font-medium">Closed for the season</legend>
          <div className="flex flex-wrap gap-2">{MONTHS.map((m, i) => (
            <label key={m} className="chip h-9 cursor-pointer gap-1.5 has-[:checked]:border-gray-500 has-[:checked]:bg-gray-100"><input type="checkbox" name="closed_month" value={i + 1} defaultChecked={b.closedMonths.split(",").includes(String(i + 1))} />{m}</label>))}</div>
          <label className="flex items-center gap-2"><input type="checkbox" name="temp_closed" value="1" defaultChecked={b.tempClosed} className="size-4" />Temporarily closed (until I untick this)</label></fieldset>
        <div className="field"><label htmlFor="faqs" className="label">Questions travellers ask (up to {faqMax} on your plan)</label>
          <textarea id="faqs" name="faqs" rows={4} maxLength={4000} defaultValue={b.faqs} placeholder="Is parking free? | Yes, for guests." className="w-full px-3 py-2" /><p className="hint">One per line: question | answer</p></div>
        {!!b.destination.places && <fieldset className="space-y-2"><legend className="font-medium">Hide nearby attractions</legend>
          <div className="flex flex-wrap gap-2">{rows(b.destination.places).map(([p]) => p.split(":")[0].trim()).map((name) => (
            <label key={name} className="chip h-9 cursor-pointer gap-1.5 has-[:checked]:border-gray-500 has-[:checked]:bg-gray-100"><input type="checkbox" name="hide_place" value={name} defaultChecked={b.hiddenPlaces.split("\n").includes(name)} />{name}</label>))}</div>
          <p className="hint">Ticked places are left off your profile.</p></fieldset>}
        {attrFields(group, custom).map((f) => (
          <fieldset key={f.key} className="space-y-2"><legend className="font-medium">{f.label}</legend>
            {f.kind === "multi" ? <div className="flex flex-wrap gap-2">{f.options.map((o) => (
              <label key={o} className="chip h-9 cursor-pointer gap-1.5 has-[:checked]:border-pine-700 has-[:checked]:bg-pine-50"><input type="checkbox" name={`a_${f.key}`} value={o} defaultChecked={has(f.key, o)} />{o}</label>))}</div>
            : f.kind === "one" ? <select name={`a_${f.key}`} defaultValue={String(a[f.key] ?? "")} aria-label={f.label} className="input h-10"><option value="">Not set</option>{f.options.map((o) => <option key={o}>{o}</option>)}</select>
            : f.kind === "time" ? <input type="time" name={`a_${f.key}`} defaultValue={String(a[f.key] ?? "")} aria-label={f.label} className="input h-10 w-36" />
            : f.kind === "number" ? <label className="flex items-center gap-2">{f.unit === "₹" && "₹"}<input type="number" name={`a_${f.key}`} min={0} max={f.max} step="any" defaultValue={String(a[f.key] ?? "")} aria-label={f.label} className="input h-10 w-28" />{f.unit !== "₹" && f.unit}</label>
            : <><textarea name={`a_${f.key}`} rows={3} defaultValue={Array.isArray(a[f.key]) ? (a[f.key] as string[]).join("\n") : ""} aria-label={f.label} className="w-full px-3 py-2" /><p className="hint">{f.hint}</p></>}
          </fieldset>
        ))}
        <fieldset className="space-y-2"><legend className="font-medium">Opening hours <span className="font-normal text-gray-500">(India time)</span></legend>
          <div className="space-y-2">{DAYS.map((d) => { const w = hrs[d], t = w && w !== "24h" ? w.split("-") : ["09:00", "18:00"]; return (
            <div key={d} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <label className="flex w-32 items-center gap-2"><input type="checkbox" name={`h_${d}_on`} value="1" defaultChecked={!!w} className="size-4" />{DAY_NAME[d]}</label>
              <input type="time" name={`h_${d}_open`} defaultValue={t[0]} aria-label={`${DAY_NAME[d]} opens`} className="input h-9 w-32" />
              <span className="text-gray-500">to</span>
              <input type="time" name={`h_${d}_close`} defaultValue={t[1]} aria-label={`${DAY_NAME[d]} closes`} className="input h-9 w-32" />
              <label className="flex items-center gap-1.5 text-gray-600"><input type="checkbox" name={`h_${d}_all`} value="1" defaultChecked={w === "24h"} className="size-4" />24 hours</label>
            </div>); })}</div>
          <p className="hint">Tick the days you are open. Shown on your page with an Open now label, and used by the Open now search filter. Leave every day unticked to show no hours.</p></fieldset>
        <fieldset className="space-y-2"><legend className="font-medium">In Hindi <span className="font-normal text-gray-500">(optional)</span></legend>
          <input name="nameHi" lang="hi" maxLength={100} defaultValue={b.nameHi ?? ""} placeholder="व्यवसाय का नाम" aria-label="Business name in Hindi" className="input h-10 w-full" />
          <textarea name="descriptionHi" lang="hi" rows={3} maxLength={2000} defaultValue={b.descriptionHi ?? ""} placeholder="विवरण" aria-label="Description in Hindi" className="w-full px-3 py-2" />
          <p className="hint">Shown to travellers who switch the site to हिन्दी. Leave empty to show your English.</p></fieldset>
        <button className="btn-primary h-10 px-5">Save details</button>
      </form>
    </section>
  );
}
