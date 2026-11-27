import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import BusinessForm from "@/components/BusinessForm";
import { audit, requireSales } from "@/lib/admin";
import { businessFromForm } from "@/lib/business";
import { db } from "@/lib/db";
import { createPayment, rupees } from "@/lib/payments";
import { processPhoto } from "@/lib/photos";
export const dynamic = "force-dynamic";
export const metadata = { title: "Sales", robots: { index: false, follow: false } };
const SITE = process.env.SITE_URL ?? "http://localhost:3000";

// BIZ-08: sales creates the listing (pending, no owner) and sends the owner a secret claim link
async function createAssisted(fd: FormData) {
  "use server";
  const user = await requireSales();
  const data = await businessFromForm(fd);
  if (!data) redirect("/sales?msg=" + encodeURIComponent("Fill in every field, with a 10-digit WhatsApp number."));
  const b = await db.business.create({ data: { ...data, createdById: user.id, claimToken: randomBytes(24).toString("base64url") } });
  await audit(user.id, "business.assisted", `business:${b.id}`);
  redirect(`/sales?msg=${encodeURIComponent(`Created ${b.name}. Send the owner their claim link below.`)}`);
}

// PAY-12: sales records cash / bank / UPI collected in person; it stays pending until an admin approves it
async function recordOffline(fd: FormData) {
  "use server";
  const user = await requireSales();
  const id = Number(fd.get("businessId")), method = String(fd.get("method")), reference = String(fd.get("reference") ?? "").trim().slice(0, 100);
  const mine = await db.business.findFirst({ where: { id, ...(user.isAdmin ? {} : { createdById: user.id }) } });
  if (!mine || !OFFLINE.includes(method) || !reference) redirect("/sales?msg=" + encodeURIComponent("Choose a listing and method, and enter the receipt / UTR number."));
  const file = fd.get("proof");
  let proof: string | undefined;
  if (file instanceof File && file.size) {
    try { proof = await processPhoto(Buffer.from(await file.arrayBuffer()), 300); } catch (e) { redirect("/sales?msg=" + encodeURIComponent((e as Error).message)); }
  }
  const gstin = String(fd.get("gstin") ?? "").trim().toUpperCase() || null;
  const r = await createPayment(id, String(fd.get("plan")), method, user.id, gstin, { reference, proof });
  if ("error" in r) redirect("/sales?msg=" + encodeURIComponent(r.error ?? ""));
  await audit(user.id, "payment.offline", `payment:${r.payment.id}`, `${method} ${rupees(r.payment.totalPaise)} ref ${reference}`);
  redirect("/sales?msg=" + encodeURIComponent(`Recorded ${rupees(r.payment.totalPaise)} for ${mine.name}. It activates once an admin approves it.`));
}
const OFFLINE = ["cash", "bank", "upi"];

export default async function Sales({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const user = await requireSales();
  // RBAC-05: a sales executive sees only the listings they created; admins see every assisted listing
  const [list, plans] = await Promise.all([db.business.findMany({
    where: user.isAdmin ? { createdById: { not: null } } : { createdById: user.id },
    include: { owner: { select: { mobile: true } }, destination: true, category: true, payments: { where: { method: { in: OFFLINE } }, orderBy: { createdAt: "desc" } } }, orderBy: { createdAt: "desc" },
  }), db.plan.findMany({ where: { pricePaise: { gt: 0 } }, orderBy: { sort: "asc" } })]);
  const { msg } = await searchParams;
  const i = "input";
  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-4 py-10 md:px-8">
      <h1 className="text-3xl font-semibold tracking-tight">Sales: assisted listings</h1>
      {msg && <p className="notice">{msg}</p>}
      <section className="space-y-2">
        <h2 className="font-semibold">My listings ({list.length})</h2>
        {list.map((b) => {
          const link = b.claimToken && `${SITE}/claim/${b.claimToken}`;
          const wa = link && `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(`Namaste ${b.ownerName}, your business ${b.name} is listed on YatraKhoj. Sign in with this number to take control of it: ${link}`)}`;
          return (
            <div key={b.id} className="space-y-1 rounded-2xl border border-gray-200/80 bg-white p-4 text-sm">
              <p><b>{b.name}</b> · {b.category.name} · {b.destination.name} · <span className="rounded bg-gray-100 px-2">{b.status}</span></p>
              {link
                ? <p className="break-all text-gray-600">Unclaimed. Claim link: <code>{link}</code> · <a href={wa!} target="_blank" className="underline">Send on WhatsApp</a></p>
                : <p className="text-green-700">Claimed by {b.owner?.mobile}</p>}
              <p className="text-gray-600">Plan: {b.plan}{b.planExpiresAt && ` until ${b.planExpiresAt.toLocaleDateString("en-IN")}`}</p>
              {b.payments.map((p) => <p key={p.id} className="text-gray-600">{p.createdAt.toLocaleDateString("en-IN")} · {p.plan} · {rupees(p.totalPaise)} {p.method} · <b>{p.status.replace("_", " ")}</b>{p.failureReason && ` (${p.failureReason})`}</p>)}
            </div>
          );
        })}
      </section>
      {list.length > 0 && <section className="space-y-2">
        <h2 className="font-semibold">Record an offline payment</h2>
        <form action={recordOffline} className="grid gap-2 text-sm sm:grid-cols-2">
          <select name="businessId" required className={i}>{list.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
          <select name="plan" required className={i}>{plans.map((p) => <option key={p.key} value={p.key}>{p.name}, {rupees(p.pricePaise)} + GST</option>)}</select>
          <select name="method" required className={i}><option value="upi">UPI</option><option value="bank">Bank transfer</option><option value="cash">Cash</option></select>
          <input name="reference" required maxLength={100} placeholder="UTR / receipt number" className={i} />
          <input name="gstin" maxLength={15} placeholder="Customer GSTIN (optional)" className={`${i} uppercase`} />
          <label>Proof photo (optional) <input name="proof" type="file" accept="image/jpeg,image/png,image/webp" /></label>
          <button className="btn-primary h-11 sm:col-span-2">Record payment (amount is worked out from the plan, incl. GST and any pro-rating)</button>
        </form>
      </section>}
      <section className="space-y-2">
        <h2 className="font-semibold">Add a listing for a business</h2>
        <BusinessForm action={createAssisted} submit="Create listing (goes to approval)" />
      </section>
    </main>
  );
}
