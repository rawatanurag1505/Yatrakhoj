import { body, mine, own, ownError } from "@/lib/api";
import { addUnit, listUnits } from "@/lib/units";

type Ctx = { params: Promise<{ id: string }> };

// What the business rents out (rooms or vehicles) with the dates closed from today on. Prices are whole rupees per night (stays) or per day (vehicles).
// Owner or admin only; food businesses have no units.
export const GET = (_: Request, { params }: Ctx) => mine(async (u) => {
  const list = await listUnits(u, Number((await params).id));
  return list ? own({ data: list.map((x) => ({ id: x.id, name: x.name, capacity: x.capacity, quantity: x.quantity, price: x.pricePaise / 100, currency: "INR", closedDates: x.days.map((d) => d.day) })) }) : ownError("Not found.", 404);
});

// { name, capacity (guests, 1-50), quantity (how many you have, 1-500), price (whole rupees) }
export const POST = (req: Request, { params }: Ctx) => mine(async (u) => {
  const b = await body(req);
  if (!b) return ownError("Send a JSON body.", 400);
  const r = await addUnit(u, Number((await params).id), { name: String(b.name ?? ""), capacity: Number(b.capacity), quantity: Number(b.quantity), rupees: Number(b.price), bed: String(b.bed ?? ""), size: b.size ? Number(b.size) : undefined, features: String(b.features ?? "") });
  return r.ok ? own({ ok: true, id: r.id }) : ownError(r.message, r.notFound ? 404 : 400);
});
