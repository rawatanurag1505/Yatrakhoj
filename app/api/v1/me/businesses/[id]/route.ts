import { body, mine, own, ownError } from "@/lib/api";
import { parseAttrs, type Attrs } from "@/lib/attributes";
import { db } from "@/lib/db";
import { saveDetails } from "@/lib/details";
import { ownBusinesses } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };
const str = (v: unknown) => (v == null ? "" : String(v));

// Send only what changes: priceFrom, priceTo (whole rupees, null clears), pin ("30.4833, 79.0833" or null), nameHi, descriptionHi, and
// attrs, an object of this category's detail fields (same keys the dashboard shows; null or "" clears one). Owner or admin only.
export const PATCH = (req: Request, { params }: Ctx) => mine(async (u) => {
  const id = Number((await params).id);
  const cur = await db.business.findFirst({ where: { id, ...ownBusinesses(u) } });
  if (!cur) return ownError("Not found.", 404);
  const b = await body(req);
  if (!b) return ownError("Send a JSON body.", 400);
  const has = (k: string) => k in b;
  const val: Record<string, string> = {
    priceFrom: has("priceFrom") ? str(b.priceFrom) : str(cur.priceFrom), priceTo: has("priceTo") ? str(b.priceTo) : str(cur.priceTo),
    pin: has("pin") ? str(b.pin) : cur.lat != null ? `${cur.lat}, ${cur.lng}` : "",
    nameHi: has("nameHi") ? str(b.nameHi) : str(cur.nameHi), descriptionHi: has("descriptionHi") ? str(b.descriptionHi) : str(cur.descriptionHi),
  };
  const attrs: Attrs = { ...parseAttrs(cur.attrs) };
  if (b.attrs && typeof b.attrs === "object" && !Array.isArray(b.attrs))
    for (const [k, v] of Object.entries(b.attrs)) if (v == null || v === "") delete attrs[k]; else attrs[k] = v as Attrs[string];
  // lists arrive as arrays; the shared form logic wants them as one line per item for text fields and as repeated values for choices
  const one = (k: string) => { const v = attrs[k.slice(2)]; return Array.isArray(v) ? v.join("\n") : str(v); };
  const many = (k: string) => { const v = attrs[k.slice(2)]; return Array.isArray(v) ? v.map(String) : []; };
  const r = await saveDetails(id, (k) => (k.startsWith("a_") ? one(k) : (val[k] ?? "").trim()), many);
  return r.ok ? own({ ok: true }) : ownError(r.message, 400);
});
