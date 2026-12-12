import { notifyOwner } from "@/lib/inbox";
import { cookies } from "next/headers";
import { z } from "zod";
import { attributed, CMP_COOKIE } from "@/lib/analytics";
import { db } from "@/lib/db";
import { waUrl } from "@/lib/enquiry";
import { getLang } from "@/lib/lang";
import { alertOwner } from "@/lib/notifications";

const Body = z.object({
  businessId: z.number().int(), name: z.string().min(1).max(80),
  mobile: z.string().regex(/^\d{10}$/), details: z.record(z.string(), z.string().max(200)), source: z.string().max(40).default("direct"),
});

export async function POST(req: Request) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "Invalid details" }, { status: 400 });
  const { businessId, name, mobile, details, source } = p.data;
  const biz = await db.business.findFirst({ where: { id: businessId, status: "approved" } });
  if (!biz) return Response.json({ error: "Business not found" }, { status: 404 });

  // ENQ-08 rate limit: 10/hour per mobile (ponytail: per-IP/device + CAPTCHA later)
  const hourAgo = new Date(Date.now() - 3600_000);
  if ((await db.enquiry.count({ where: { mobile, createdAt: { gt: hourAgo } } })) >= 10)
    return Response.json({ error: "Too many enquiries, try again later" }, { status: 429 });

  // ENQ-09 repeat enquiries to the same business within 24h share one lead
  const dayAgo = new Date(Date.now() - 86400_000);
  const existing = await db.enquiry.findFirst({ where: { businessId, mobile, createdAt: { gt: dayAgo } } });
  const cmp = await attributed((await cookies()).get(CMP_COOKIE)?.value);
  const e = existing ?? (await db.enquiry.create({
    data: { ref: "YK" + Date.now().toString(36).toUpperCase(), businessId, name, mobile, details: JSON.stringify(details), source,
      campaignId: cmp?.businessId === businessId ? cmp.id : null },
  }));
  // NOT matrix: new enquiry -> owner on WhatsApp and push. First enquiry only (repeats share one lead); never blocks the traveller.
  if (!existing) await notifyOwner(businessId, `New enquiry from ${name} for ${biz.name}.`, `/dashboard/${businessId}?s=leads`, "enquiries");
  if (!existing) alertOwner(businessId, "new_enquiry", String(e.id), { template: "yk_new_enquiry", vars: [name, biz.name] }, { title: "New enquiry", body: `${name} asked about ${biz.name}`, url: "/enquiries" }).catch(() => {});
  return Response.json({ ref: e.ref, url: waUrl(biz, { name, ref: e.ref, details, lang: await getLang() }) });
}
