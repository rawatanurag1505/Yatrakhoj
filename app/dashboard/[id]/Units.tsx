import { Plus } from "@phosphor-icons/react/dist/ssr";
import Drawer from "@/components/Drawer";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { todayIst } from "@/lib/bookings";
import { currentUser } from "@/lib/session";
import { addUnit, closeDates, removeUnit } from "@/lib/units";

const back = (bid: number, m: string): never => redirect(`/dashboard/${bid}?s=profile&msg=${encodeURIComponent(m)}#units`);

// Phase 3 groundwork: owners list what they rent out and close dates. Travellers can't book from this yet; it is shown on the listing later.
// The rules live in lib/units.ts.
async function add(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid")), user = await currentUser();
  if (user) back(bid, (await addUnit(user, bid, { name: String(fd.get("name") ?? ""), capacity: Number(fd.get("capacity")), quantity: Number(fd.get("quantity")), rupees: Number(fd.get("price")), bed: String(fd.get("bed") ?? ""), size: fd.get("size") ? Number(fd.get("size")) : undefined, features: String(fd.get("features") ?? "") })).message);
}
async function remove(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid")), user = await currentUser();
  if (user) back(bid, (await removeUnit(user, bid, Number(fd.get("id")))).message);
}
async function close(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid")), user = await currentUser(), from = String(fd.get("from"));
  if (user) back(bid, (await closeDates(user, bid, Number(fd.get("id")), from, String(fd.get("to") || from), fd.get("open") === "1")).message);
}

export default async function Units({ b }: { b: { id: number; category: { groupName: string } } }) {
  if (b.category.groupName === "Food") return null;
  const today = todayIst();
  const units = await db.unit.findMany({ where: { businessId: b.id }, orderBy: { id: "asc" }, include: { days: { where: { quantity: 0, day: { gte: today } }, orderBy: { day: "asc" }, take: 15 } } });
  const stay = b.category.groupName === "Stay";
  return (
    <section id="units" className="scroll-mt-24 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight">{stay ? "Rooms and availability" : "Vehicles and availability"}</h2>
        <Drawer label={stay ? "Add room" : "Add vehicle"} primary icon={<Plus size={16} />}>
          <form action={add} className="grid grid-cols-2 gap-4"><input type="hidden" name="bid" value={b.id} />
          <label className="grid content-start gap-1.5">Name<input name="name" required maxLength={60} placeholder={stay ? "Deluxe double" : "Innova"} className="input" /></label>
          <label className="grid content-start gap-1.5">Guests<input name="capacity" type="number" min={1} max={50} defaultValue={2} required className="input" /></label>
          <label className="grid content-start gap-1.5">How many<input name="quantity" type="number" min={1} max={500} defaultValue={1} required className="input" /></label>
          <label className="grid content-start gap-1.5">Price ₹ {stay ? "per night" : "per day"}<input name="price" type="number" min={1} required className="input" /></label>
          {stay && <>
          <label className="grid content-start gap-1.5">Bed<input name="bed" maxLength={40} placeholder="1 king bed" className="input" /></label>
          <label className="grid content-start gap-1.5">Size (sq ft)<input name="size" type="number" min={1} max={5000} className="input" /></label>
          <label className="grid content-start gap-1.5">Features<input name="features" maxLength={100} placeholder="Mountain view, Balcony" className="input" /></label></>}
          <button className="btn-primary col-span-2 h-11">Save</button>
        </form>
        </Drawer>
      </div>
      <div className="space-y-4 rounded-[1.25rem] border border-gray-200/80 bg-white p-5 text-sm">
        <p className="hint">List what you rent out and close the dates you can&apos;t take guests. Online booking is coming; for now this keeps your details ready.</p>
        {units.map((u) => (
          <div key={u.id} className="space-y-2 border-b border-gray-100 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span><b className="font-medium">{u.name}</b> · {u.quantity} available · up to {u.capacity} guests · <span className="font-mono">₹{(u.pricePaise / 100).toLocaleString("en-IN")}</span></span>
              <form action={remove}><input type="hidden" name="bid" value={b.id} /><input type="hidden" name="id" value={u.id} /><button className="btn-ghost h-8 px-3 text-xs">Remove</button></form>
            </div>
            {u.days.length > 0 && <p className="text-xs text-gray-500">Closed: {u.days.map((d) => d.day).join(", ")}{u.days.length === 15 && " …"}</p>}
            {[["Close", false], ["Reopen", true]].map(([label, open]) => (
              <form key={String(label)} action={close} className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="bid" value={b.id} /><input type="hidden" name="id" value={u.id} />{open && <input type="hidden" name="open" value="1" />}
                <input type="date" name="from" min={today} required aria-label={`${label} from`} className="input h-9 w-40" />
                <span className="text-gray-500">to</span><input type="date" name="to" min={today} aria-label={`${label} to (optional)`} className="input h-9 w-40" />
                <button className="btn-ghost h-9 px-3">{String(label)} dates</button>
              </form>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
