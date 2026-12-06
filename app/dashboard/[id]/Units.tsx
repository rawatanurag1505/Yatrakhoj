import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { setClosed, todayIst } from "@/lib/bookings";
import { owned } from "./Social";

const back = (bid: number, m: string): never => redirect(`/dashboard/${bid}?msg=${encodeURIComponent(m)}#units`);
const unitOf = (bid: number, id: number) => db.unit.findFirst({ where: { id, businessId: bid } });

// Phase 3 groundwork: owners list what they rent out and close dates. Travellers can't book from this yet; it is shown on the listing later.
async function add(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid")), name = String(fd.get("name") ?? "").trim().slice(0, 60);
  const capacity = Number(fd.get("capacity")), quantity = Number(fd.get("quantity")), rupees = Number(fd.get("price"));
  if (!(await owned(bid))) return;
  if (!name || ![capacity, quantity, rupees].every(Number.isInteger) || capacity < 1 || capacity > 50 || quantity < 1 || quantity > 500 || rupees < 1 || rupees > 1_000_000) back(bid, "Enter a name, whole numbers for guests and how many you have, and a price in rupees.");
  if ((await db.unit.count({ where: { businessId: bid } })) >= 30) back(bid, "You can list up to 30 types.");
  await db.unit.create({ data: { businessId: bid, name, capacity, quantity, pricePaise: rupees * 100 } });
  back(bid, "Added.");
}
async function remove(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid"));
  if (!(await owned(bid)) || !(await unitOf(bid, Number(fd.get("id"))))) return;
  await db.unit.delete({ where: { id: Number(fd.get("id")) } });
  back(bid, "Removed.");
}
async function close(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid")), open = fd.get("open") === "1";
  if (!(await owned(bid)) || !(await unitOf(bid, Number(fd.get("id"))))) return;
  const from = String(fd.get("from")), to = String(fd.get("to") || from);
  back(bid, (await setClosed(Number(fd.get("id")), from, to, !open)) ? (open ? "Dates reopened." : "Dates closed.") : "Pick dates from today on, up to a year.");
}

export default async function Units({ b }: { b: { id: number; category: { groupName: string } } }) {
  if (b.category.groupName === "Food") return null;
  const today = todayIst();
  const units = await db.unit.findMany({ where: { businessId: b.id }, orderBy: { id: "asc" }, include: { days: { where: { quantity: 0, day: { gte: today } }, orderBy: { day: "asc" }, take: 15 } } });
  const stay = b.category.groupName === "Stay";
  return (
    <section id="units" className="scroll-mt-24 space-y-2">
      <h2 className="text-xl font-semibold tracking-tight">{stay ? "Rooms and availability" : "Vehicles and availability"}</h2>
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
        <form action={add} className="flex flex-wrap items-end gap-2"><input type="hidden" name="bid" value={b.id} />
          <label className="space-y-1">Name<input name="name" required maxLength={60} placeholder={stay ? "Deluxe double" : "Innova"} className="input h-10 w-44" /></label>
          <label className="space-y-1">Guests<input name="capacity" type="number" min={1} max={50} defaultValue={2} required className="input h-10 w-20" /></label>
          <label className="space-y-1">How many<input name="quantity" type="number" min={1} max={500} defaultValue={1} required className="input h-10 w-24" /></label>
          <label className="space-y-1">Price ₹ {stay ? "per night" : "per day"}<input name="price" type="number" min={1} required className="input h-10 w-32" /></label>
          <button className="btn-primary h-10 px-4">Add</button>
        </form>
      </div>
    </section>
  );
}
