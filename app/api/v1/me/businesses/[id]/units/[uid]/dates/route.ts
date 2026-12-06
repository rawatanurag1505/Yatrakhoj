import { body, mine, own, ownError } from "@/lib/api";
import { closeDates } from "@/lib/units";

// { from: "2027-01-10", to: "2027-01-12" (optional, inclusive; defaults to from), closed: true | false }
// Closes the nights, or reopens them with closed: false. Dates are yyyy-mm-dd (India time), from today on and within a year.
export const PUT = (req: Request, { params }: { params: Promise<{ id: string; uid: string }> }) => mine(async (u) => {
  const b = await body(req), p = await params;
  if (!b || typeof b.from !== "string" || typeof b.closed !== "boolean") return ownError("Send {\"from\": \"yyyy-mm-dd\", \"to\": \"yyyy-mm-dd\", \"closed\": true}.", 400);
  const r = await closeDates(u, Number(p.id), Number(p.uid), b.from, typeof b.to === "string" ? b.to : b.from, !b.closed);
  return r.ok ? own({ ok: true }) : ownError(r.message, r.notFound ? 404 : 400);
});
