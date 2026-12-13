import { CurrencyInr, Plus } from "@phosphor-icons/react/dist/ssr";
import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import FormDraft from "@/components/FormDraft";
import ClearDraft from "@/components/ClearDraft";
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import BusinessForm from "@/components/BusinessForm";
import StatusPill from "@/components/StatusPill";
import { audit, requireSales } from "@/lib/admin";
import { businessFromForm } from "@/lib/business";
import { db } from "@/lib/db";
import { OFFLINE } from "@/lib/crm";
import { rupees } from "@/lib/payments";
import { recordOffline } from "../actions";
export const dynamic = "force-dynamic";
const SITE = process.env.SITE_URL ?? "http://localhost:3000";

// BIZ-08: sales creates the listing (pending, no owner) and sends the owner a secret claim link
async function createAssisted(fd: FormData) {
  "use server";
  const user = await requireSales();
  const data = await businessFromForm(fd);
  if (typeof data === "string") redirect("/sales/listings?msg=" + encodeURIComponent(data));
  const b = await db.business.create({ data: { ...data, createdById: user.id, claimToken: randomBytes(24).toString("base64url") } });
  await audit(user.id, "business.assisted", `business:${b.id}`);
  redirect(`/sales/listings?created=1&msg=${encodeURIComponent(`Created ${b.name}. Send the owner their claim link below.`)}`);
}


export default async function Sales({ searchParams }: { searchParams: Promise<{ msg?: string; created?: string }> }) {
  const user = await requireSales();
  // RBAC-05: a sales executive sees only the listings they created; admins see every assisted listing
  const [list, plans] = await Promise.all([db.business.findMany({
    where: user.isAdmin ? { createdById: { not: null } } : { createdById: user.id },
    include: { owner: { select: { mobile: true } }, destination: true, category: true, payments: { where: { method: { in: OFFLINE } }, orderBy: { createdAt: "desc" } } }, orderBy: { createdAt: "desc" },
  }), db.plan.findMany({ where: { pricePaise: { gt: 0 } }, orderBy: { sort: "asc" } })]);
  const { msg, created } = await searchParams;
  const i = "input";
  return (
    <main className="max-w-3xl space-y-10">
      <PageHeader title="Assisted listings">
        {list.length > 0 && <Drawer label="Record payment" title="Record an offline payment" icon={<CurrencyInr size={16} />}>
          <form action={recordOffline} className="grid gap-4 sm:grid-cols-2"><input type="hidden" name="back" value="/sales/listings" />
          <label className="field"><span className="label">Listing</span><select name="businessId" required className={i}>{list.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <label className="field"><span className="label">Plan</span><select name="plan" required className={i}>{plans.map((p) => <option key={p.key} value={p.key}>{p.name}, {rupees(p.pricePaise)} + GST</option>)}</select></label>
          <label className="field"><span className="label">Paid by</span><select name="method" required className={i}><option value="upi">UPI</option><option value="bank">Bank transfer</option><option value="cash">Cash</option></select></label>
          <label className="field"><span className="label">UTR or receipt number</span><input name="reference" required maxLength={100} className={i} /></label>
          <label className="field"><span className="label">Customer GSTIN (optional)</span><input name="gstin" maxLength={15} className={`${i} uppercase`} /></label>
          <label className="field"><span className="label">Proof photo (optional)</span><input name="proof" type="file" accept="image/jpeg,image/png,image/webp" /></label>
          <p className="hint sm:col-span-2">The amount is worked out from the plan, including GST and any pro-rating.</p>
          <button className="btn-primary h-11 sm:col-span-2">Record payment</button>
        </form>
        </Drawer>}
        <Drawer label="Add listing" title="Add a listing for a business" primary icon={<Plus size={16} />}>
          <FormDraft key={msg ? Date.now() : "new"} name="yk_assisted_draft"><BusinessForm action={createAssisted} submit="Create listing (goes to approval)" /></FormDraft>
        </Drawer>
      </PageHeader>
      {created && <ClearDraft name="yk_assisted_draft" />}
      {msg && <p className="notice">{msg}</p>}
      <section className="divide-y divide-gray-200 border-t-2 border-pine-900">
        <h2 className="py-3 font-bold text-pine-900">My listings ({list.length})</h2>
        {!list.length && <p className="py-4 text-sm text-gray-500">None yet. Choose Add listing and its claim link appears here.</p>}
        {list.map((b) => {
          const link = b.claimToken && `${SITE}/claim/${b.claimToken}`;
          const wa = link && `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(`Namaste ${b.ownerName}, your business ${b.name} is listed on YatraKhoj. Sign in with this number to take control of it: ${link}`)}`;
          return (
            <div key={b.id} className="space-y-1 py-4 text-sm">
              <p><b>{b.name}</b> · {b.category.name} · {b.destination.name} · <StatusPill status={b.status} /></p>
              {link
                ? <p className="break-all text-gray-600">Unclaimed. Claim link: <code>{link}</code> · <a href={wa!} target="_blank" className="underline">Send on WhatsApp</a></p>
                : <p className="text-green-700">Claimed by {b.owner?.mobile}</p>}
              <p className="text-gray-600">Plan: {b.plan}{b.planExpiresAt && ` until ${b.planExpiresAt.toLocaleDateString("en-IN")}`}</p>
              {b.payments.map((p) => <p key={p.id} className="text-gray-600">{p.createdAt.toLocaleDateString("en-IN")} · {p.plan} · {rupees(p.totalPaise)} {p.method} · <b>{p.status.replace("_", " ")}</b>{p.failureReason && ` (${p.failureReason})`}</p>)}
            </div>
          );
        })}
      </section>
    </main>
  );
}
