import { body, mine, own, ownError } from "@/lib/api";
import { setOutcome } from "@/lib/leads";

// { outcome: "booked" | "not_booked" }: did the trip happen. The business never sees this.
export const PATCH = (req: Request, { params }: { params: Promise<{ id: string }> }) => mine(async (u) => {
  const r = await setOutcome(u.mobile, Number((await params).id), String((await body(req))?.outcome));
  return r.count ? own({ ok: true }) : ownError("Not found, or outcome must be booked or not_booked.", 404);
});
