import { z } from "zod";
import { attributed, CMP_COOKIE, record } from "@/lib/analytics";
import { analyticsOn } from "@/lib/consent";
import { visitor } from "@/lib/session";

const Ev = z.object({
  type: z.string().max(40), businessId: z.number().int().optional(), businessIds: z.array(z.number().int()).max(60).optional(),
  destinationId: z.number().int().optional(), source: z.string().max(40).optional(),
  props: z.record(z.string().max(20), z.union([z.string().max(120), z.number(), z.boolean()])).optional(),
});
const Body = z.object({ events: z.array(Ev).max(10) });

// Browser beacon. Always 204 so tracking never breaks a page. ponytail: no per-IP rate limit; dedupe caps what one session can add
export async function POST(req: Request) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success || !(await analyticsOn())) return new Response(null, { status: 204 }); // opt-in: no consent, nothing stored, no cookie set
  const who = await visitor(req);
  // link_click only ever comes from the /go redirect, never from the browser
  await record(p.data.events.filter((e) => e.type !== "link_click"), { ...who, cmp: await attributed(who.jar.get(CMP_COOKIE)?.value) });
  return new Response(null, { status: 204 });
}
