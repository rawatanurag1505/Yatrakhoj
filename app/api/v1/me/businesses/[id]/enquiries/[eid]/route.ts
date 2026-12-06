import { body, mine, own, ownError } from "@/lib/api";
import { updateLead } from "@/lib/leads";

// Any of: status (new, contacted, interested, follow-up, booked, lost, closed), note (private, 1,000 characters), followUpAt (ISO time, or null to clear).
export const PATCH = (req: Request, { params }: { params: Promise<{ id: string; eid: string }> }) => mine(async (u) => {
  const p = await params, b = await body(req);
  if (!b) return ownError("Send a JSON body.", 400);
  const at = b.followUpAt == null ? b.followUpAt : new Date(String(b.followUpAt));
  if (at instanceof Date && isNaN(+at)) return ownError("followUpAt must be an ISO date-time or null.", 400);
  const patch = { ...("status" in b && { status: String(b.status) }), ...("note" in b && { note: String(b.note ?? "") }), ...("followUpAt" in b && { followUpAt: at as Date | null }) };
  return (await updateLead(u, Number(p.eid), patch, Number(p.id))) ? own({ ok: true }) : ownError("Not found, or nothing valid to change.", 404);
});
