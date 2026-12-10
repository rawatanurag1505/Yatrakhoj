import { db } from "@/lib/db";

// The listing fields, shared by /register and /sales
export default async function BusinessForm({ action, owner = "", whatsapp = "", submit }: { action: (fd: FormData) => Promise<void>; owner?: string; whatsapp?: string; submit: string }) {
  const [dests, cats] = await Promise.all([db.destination.findMany({ where: { published: true } }), db.category.findMany({ where: { active: true } })]);
  const F = ({ id, label, hint, children, wide }: { id: string; label: string; hint?: string; children: React.ReactNode; wide?: boolean }) => (
    <div className={`field ${wide ? "sm:col-span-2" : ""}`}><label htmlFor={id} className="label">{label}</label>{children}{hint && <p className="hint">{hint}</p>}</div>
  );
  return (
    <form action={action} className="grid gap-5 sm:grid-cols-2">
      <F id="bf-name" label="Business name" wide><input id="bf-name" name="name" required className="input" /></F>
      <F id="bf-owner" label="Owner name"><input id="bf-owner" name="owner" required defaultValue={owner} autoComplete="name" className="input" /></F>
      <F id="bf-wa" label="WhatsApp number" hint="Enquiries arrive here."><input id="bf-wa" name="whatsapp" required pattern="[0-9]{10}" inputMode="numeric" defaultValue={whatsapp} placeholder="10 digits" className="input font-mono" /></F>
      <F id="bf-cat" label="Category"><select id="bf-cat" name="category" className="input">{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></F>
      <F id="bf-dest" label="Destination"><select id="bf-dest" name="destination" className="input">{dests.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></F>
      <F id="bf-addr" label="Address" wide><input id="bf-addr" name="address" required className="input" /></F>
      <F id="bf-desc" label="Description" hint="What you offer, what makes it worth the trip, anything a traveller should know." wide>
        <textarea id="bf-desc" name="description" rows={4} className="w-full px-3.5 py-3 text-[15px]" /></F>
      <div className="sm:col-span-2"><button className="btn-primary h-12 w-full sm:w-auto sm:px-8">{submit}</button></div>
    </form>
  );
}
