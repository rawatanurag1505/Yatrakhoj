import { z } from "zod";
import { attributed, CMP_COOKIE, record } from "@/lib/analytics";
import { analyticsOn } from "@/lib/consent";
import { digest } from "@/lib/auth";
import { clickAllowed, clientIp, limit } from "@/lib/limit";
import { visitor } from "@/lib/session";

const Ev = z.object({
  type: z.string().max(40), businessId: z.number().int().optional(), businessIds: z.array(z.number().int()).max(60).optional(),
  destinationId: z.number().int().optional(), source: z.string().max(40).optional(),
  props: z.record(z.string().max(20), z.union([z.string().max(120), z.number(), z.boolean()])).optional(),
});
const Body = z.object({ events: z.array(Ev).max(10) });

// Browser beacon. Always 204 so tracking never breaks a page. A session id is the visitor's to change, so one address is capped
// too: clicks feed search ranking.
export async function POST(req: Request) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success || !(await analyticsOn())) return new Response(null, { status: 204 }); // opt-in: no consent, nothing stored, no cookie set
  const ip = await clientIp();
  if (ip && !(await limit(`ev:${digest(ip)}`, 600, 3600_000))) return new Response(null, { status: 204 });
  const who = await visitor(req);
  // link_click only ever comes from the /go redirect, never from the browser
  const events = [];
  for (const e of p.data.events) {
    if (e.type === "link_click") continue;
    if (!(await clickAllowed(ip, e.type, e.businessId))) continue;
    events.push(e);
  }
  await record(events, { ...who, cmp: await attributed(who.jar.get(CMP_COOKIE)?.value) });
  return new Response(null, { status: 204 });
}
