import PinPicker from "@/components/PinPicker";
import PhotoPicker from "@/components/PhotoPicker";
import { db } from "@/lib/db";
import { MAX_ALSO } from "@/lib/details";

// The listing fields, shared by /register and /sales
export default async function BusinessForm({ action, owner = "", whatsapp = "", submit, photos = 0 }: { action: (fd: FormData) => Promise<void>; owner?: string; whatsapp?: string; submit: string; photos?: number }) {
  const [dests, cats] = await Promise.all([db.destination.findMany({ where: { published: true } }), db.category.findMany({ where: { active: true } })]);
  const F = ({ id, label, hint, children, wide }: { id: string; label: string; hint?: string; children: React.ReactNode; wide?: boolean }) => (
    <div className={`field ${wide ? "sm:col-span-2" : ""}`}><label htmlFor={id} className="label">{label}</label>{children}{hint && <p className="hint">{hint}</p>}</div>
  );
  return (
    <form action={action} className="grid gap-5 sm:grid-cols-2">
      <F id="bf-name" label="Business name" wide><input id="bf-name" name="name" required maxLength={100} className="input" /></F>
      <F id="bf-owner" label="Owner name"><input id="bf-owner" name="owner" required maxLength={80} defaultValue={owner} autoComplete="name" className="input" /></F>
      <F id="bf-wa" label="WhatsApp number" hint="Enquiries arrive here."><input id="bf-wa" name="whatsapp" required pattern="[0-9]{10}" inputMode="numeric" defaultValue={whatsapp} placeholder="10 digits" className="input font-mono" /></F>
      <F id="bf-phone" label="Phone for calls" hint="Leave empty if it is the WhatsApp number."><input id="bf-phone" name="phone" pattern="[0-9]{10}" inputMode="numeric" placeholder="10 digits" className="input font-mono" /></F>
      <F id="bf-cat" label="Category"><select id="bf-cat" name="category" className="input">{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></F>
      <F id="bf-dest" label="Destination"><select id="bf-dest" name="destination" className="input">{dests.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></F>
      <F id="bf-addr" label="Address" wide><input id="bf-addr" name="address" required maxLength={200} className="input" /></F>
      <F id="bf-desc" label="Description" hint="At least 50 characters: what you offer, what makes it worth the trip, anything a traveller should know." wide>
        <textarea id="bf-desc" name="description" rows={4} required minLength={50} maxLength={2000} className="w-full px-3.5 py-3 text-[15px]" /></F>
      <fieldset className="space-y-2 sm:col-span-2"><legend className="label mb-2">Exact location (optional, you can add it later)</legend>
        <PinPicker centres={Object.fromEntries(dests.map((d) => [d.id, [d.lat, d.lng]]))} /></fieldset>
      <fieldset className="sm:col-span-2"><legend className="label mb-2">Other destinations you serve (up to {MAX_ALSO})</legend>
        <div className="flex flex-wrap gap-2">{dests.map((d) => <label key={d.id} className="chip h-9 cursor-pointer gap-1.5 has-[:checked]:border-pine-700 has-[:checked]:bg-pine-50"><input type="checkbox" name="also" value={d.id} />{d.name}</label>)}</div></fieldset>
      {photos > 0 && <fieldset className="sm:col-span-2"><legend className="label mb-2">Photos (optional, the first one is the cover)</legend><PhotoPicker max={photos} /></fieldset>}
      <div className="sm:col-span-2"><button className="btn-primary h-12 w-full sm:w-auto sm:px-8">{submit}</button></div>
    </form>
  );
}
