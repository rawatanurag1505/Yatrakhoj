import { notifyOwner } from "@/lib/inbox";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { attributed, CMP_COOKIE, device } from "@/lib/analytics";
import { digest } from "@/lib/auth";
import { clientIp, limit } from "@/lib/limit";
import { db } from "@/lib/db";
import { waUrl } from "@/lib/enquiry";
import { getLang } from "@/lib/lang";
import { alertOwner } from "@/lib/notifications";

const Body = z.object({
  businessId: z.number().int(), name: z.string().min(1).max(80),
  mobile: z.string().regex(/^\d{10}$/), details: z.record(z.string().max(40), z.string().max(200)).refine((d) => Object.keys(d).length <= 20), source: z.string().max(40).default("direct"),
});

export async function POST(req: Request) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "Invalid details" }, { status: 400 });
  const { businessId, name, mobile, details, source } = p.data;
  const biz = await db.business.findFirst({ where: { id: businessId, status: "approved" } });
  if (!biz) return Response.json({ error: "Business not found" }, { status: 404 });

  // ENQ-08: blocked numbers, then 10/hour per mobile, 10 per device (address + browser) and 50 per address, since Indian
  // mobile networks put many travellers behind one address. ponytail: CAPTCHA needs a provider key.
  const blocked = (await db.setting.findUnique({ where: { key: "enquiry_blocklist" } }))?.value.split("\n") ?? [];
  if (blocked.includes(mobile)) return Response.json({ error: "Too many enquiries, try again later" }, { status: 429 });
  const ip = await clientIp(), ua = req.headers.get("user-agent") ?? "";
  if (ip && !((await limit(`enq:${digest(`${ip}|${ua}`)}`, 10, 3600_000)) && (await limit(`enq-ip:${digest(ip)}`, 50, 3600_000))))
    return Response.json({ error: "Too many enquiries, try again later" }, { status: 429 });
  const hourAgo = new Date(Date.now() - 3600_000);
  if ((await db.enquiry.count({ where: { mobile, createdAt: { gt: hourAgo } } })) >= 10)
    return Response.json({ error: "Too many enquiries, try again later" }, { status: 429 });

  // the ref is random: a repeat returns the earlier one, and it must not say when that number enquired
  // ENQ-09 repeat enquiries to the same business within 24h share one lead
  const dayAgo = new Date(Date.now() - 86400_000);
  const existing = await db.enquiry.findFirst({ where: { businessId, mobile, createdAt: { gt: dayAgo } } });
  const cmp = await attributed((await cookies()).get(CMP_COOKIE)?.value);
  const e = existing ?? (await db.enquiry.create({
    data: { ref: "YK" + randomBytes(5).toString("hex").toUpperCase(), businessId, name, mobile, details: JSON.stringify(details), source,
      campaignId: cmp?.businessId === businessId ? cmp.id : null, device: device(ua) },
  }));
  // NOT matrix: new enquiry -> owner on WhatsApp and push. First enquiry only (repeats share one lead); never blocks the traveller.
  if (!existing) await notifyOwner(businessId, `New enquiry from ${name} for ${biz.name}.`, `/dashboard/${businessId}?s=leads`, "enquiries");
  if (!existing) alertOwner(businessId, "new_enquiry", String(e.id), { template: "yk_new_enquiry", vars: [name, biz.name] }, { title: "New enquiry", body: `${name} asked about ${biz.name}`, url: `/dashboard/${businessId}?s=leads` }, `New enquiry for ${biz.name}\n${name}, ${mobile}\n${Object.entries(details).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n")}\nRef ${e.ref}`).catch(() => {});
  return Response.json({ ref: e.ref, url: waUrl(biz, { name, ref: e.ref, details, lang: await getLang() }) });
}
