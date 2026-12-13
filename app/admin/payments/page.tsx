import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { activate, company, GSTIN, refund, rupees } from "@/lib/payments";
import { sendEmail } from "@/lib/email";
import { notifyOwner } from "@/lib/inbox";
import { photoUrl } from "@/lib/photos";
import Act from "../Act";
export const dynamic = "force-dynamic";

const STATUSES = ["pending_approval", "paid", "created", "failed", "rejected", "refunded", "partially_refunded"];
const back = (msg: string) => redirect(`/admin/payments?msg=${encodeURIComponent(msg)}`);

// ADM-11: who invoices come from. Only invoices issued from now on use it.
async function saveCompany(fd: FormData) {
  "use server";
  const admin = await requireAdmin("payments"), t = (k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);
  const data = { name: t("name", 100), gstin: t("gstin", 15).toUpperCase(), address: t("address", 300), prefix: t("prefix", 4).toUpperCase() };
  if (data.gstin && !GSTIN.test(data.gstin)) back("That GSTIN doesn't look right.");
  if (data.prefix && !/^[A-Z]{1,4}$/.test(data.prefix)) back("The invoice prefix is 1 to 4 letters.");
  for (const [k, value] of Object.entries(data)) await db.setting.upsert({ where: { key: `company.${k}` }, create: { key: `company.${k}`, value }, update: { value } });
  await audit(admin.id, "company.update", "setting:company", data.name);
  back("Company details saved.");
}

// tells the owner where the invoice is, in the app and (if their email is verified) by email
async function resend(fd: FormData) {
  "use server";
  const admin = await requireAdmin("payments");
  const inv = await db.invoice.findUnique({ where: { paymentId: Number(fd.get("id")) }, include: { payment: { include: { business: { include: { owner: true } } } } } });
  if (!inv) return back("No invoice for that payment.");
  const b = inv.payment.business, path = `/invoice/${inv.number}`;
  await notifyOwner(b.id, `Invoice ${inv.number} for ${b.name} is ready.`, path);
  let by = "in the app";
  if (b.owner?.email && b.owner.emailVerifiedAt) {
    try { await sendEmail(b.owner.email, `Invoice ${inv.number}`, `Your invoice: ${process.env.SITE_URL ?? "http://localhost:3000"}${path}`); by = "in the app and by email"; } catch (e) { console.error("invoice email failed", e); }
  }
  await audit(admin.id, "invoice.resend", `invoice:${inv.number}`);
  back(b.owner ? `Invoice sent ${by}.` : "This listing has no owner to send it to.");
}

// PAY-01: prices are admin-editable; existing payments keep the amount they were quoted
async function setPrice(fd: FormData) {
  "use server";
  const admin = await requireAdmin("payments"), key = String(fd.get("key")), rupee = Number(fd.get("price")), months = Number(fd.get("months"));
  const free = key === "free"; // no price or term, only limits
  if (!free && (!(rupee >= 0) || !Number.isInteger(months) || months < 1 || months > 36)) return back("Enter a price of 0 or more and 1 to 36 months.");
  const before = await db.plan.findUnique({ where: { key } });
  if (!before) return;
  // empty box = the built-in limit
  const max = (k: string) => { const raw = String(fd.get(k) ?? "").trim(), n = Number(raw); return raw && Number.isInteger(n) && n >= 0 && n <= 1000 ? n : null; };
  await db.plan.update({ where: { key }, data: { ...(!free && { pricePaise: Math.round(rupee * 100), months }), photos: max("photos"), videos: max("videos"), faqs: max("faqs") } });
  await audit(admin.id, "plan.price", `plan:${key}`, `${free ? "free" : `${before.pricePaise / 100}/${before.months}m -> ${rupee}/${months}m`} · photos/videos/faqs ${["photos", "videos", "faqs"].map((k) => max(k) ?? "default").join("/")}`);
  revalidatePath("/admin/payments");
}

// PAY-12: offline payments recorded by sales are activated only after an admin approves them
async function review(fd: FormData) {
  "use server";
  const admin = await requireAdmin("payments"), id = Number(fd.get("id")), ok = fd.get("ok") === "1", why = reason(fd);
  if (ok) {
    if (!(await activate(id, { approvedById: admin.id }))) return back("That payment was already handled.");
    await audit(admin.id, "payment.approve", `payment:${id}`, why || undefined);
  } else {
    if (!why) return;
    const r = await db.payment.updateMany({ where: { id, status: "pending_approval" }, data: { status: "rejected", approvedById: admin.id, failureReason: why } });
    if (r.count) await audit(admin.id, "payment.reject", `payment:${id}`, why);
  }
  revalidatePath("/admin/payments");
}

async function doRefund(fd: FormData) {
  "use server";
  const admin = await requireAdmin("payments"), id = Number(fd.get("id")), amount = Math.round(Number(fd.get("amount")) * 100), why = reason(fd);
  if (!why) return;
  try { await refund(id, amount); } catch (e) { return back((e as Error).message); }
  await audit(admin.id, "payment.refund", `payment:${id}`, `${rupees(amount)}: ${why}`);
  back("Refund recorded.");
}

export default async function Payments({ searchParams }: { searchParams: Promise<{ status?: string; msg?: string }> }) {
  await requireAdmin("payments");
  const sp = await searchParams, status = STATUSES.includes(sp.status ?? "") ? sp.status : undefined;
  const [plans, list] = await Promise.all([
    db.plan.findMany({ orderBy: { sort: "asc" } }),
    db.payment.findMany({ where: { status }, include: { business: { select: { id: true, name: true } }, invoice: true }, orderBy: { createdAt: "desc" }, take: 100 }), // ponytail: first 100
  ]);
  const by = new Map((await db.user.findMany({ where: { id: { in: list.map((p) => p.createdById) } }, select: { id: true, mobile: true } })).map((u) => [u.id, u.mobile]));
  const co = await company(), i = "h-9 px-3 text-sm";
  return (
    <main className="space-y-6">
      <h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.03em]">Payments</h1>
      {sp.msg && <p className="notice">{sp.msg}</p>}
      <details className="rounded-2xl border border-gray-200/80 bg-white p-4 text-sm"><summary className="cursor-pointer font-semibold">Company details on invoices</summary>
        <form action={saveCompany} className="mt-3 grid max-w-xl gap-2">
          <label className="label">Legal name<input name="name" maxLength={100} defaultValue={co.seller.name} className="input h-9" /></label>
          <label className="label">GSTIN<input name="gstin" maxLength={15} defaultValue={co.seller.gstin} className="input h-9" /></label>
          <label className="label">Address<input name="address" maxLength={300} defaultValue={co.seller.address} className="input h-9" /></label>
          <label className="label">Invoice number prefix (1 to 4 letters)<input name="prefix" maxLength={4} defaultValue={co.prefix} className="input h-9 w-28" /></label>
          <button className="btn-primary h-9 w-fit px-4">Save</button></form></details>
      <section className="space-y-2">
        <h2 className="font-semibold">Plan prices (before GST) and limits</h2>
        {plans.map((p) => (
          <form key={p.key} action={setPrice} className="flex flex-wrap items-center gap-2 text-sm">
            <input type="hidden" name="key" value={p.key} />
            <span className="w-24">{p.name}</span>
            {p.key !== "free" && <>₹<input name="price" type="number" aria-label={`${p.key} price in rupees`} min={0} step="0.01" defaultValue={p.pricePaise / 100} className={`${i} w-28`} />
            for <input name="months" type="number" aria-label={`${p.key} months`} min={1} max={36} defaultValue={p.months} className={`${i} w-16`} /> months</>}
            {(["photos", "videos", "faqs"] as const).map((k) => <label key={k} className="flex items-center gap-1">{k}<input name={k} type="number" min={0} max={1000} defaultValue={p[k] ?? ""} placeholder="default" className={`${i} w-20`} /></label>)}
            <button className="btn h-9 bg-gray-800 px-4 text-white hover:bg-gray-700">Save</button>
          </form>
        ))}
      </section>
      <section className="space-y-2">
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href="/admin/payments" className={`rounded border px-2 py-1 ${!status ? "bg-gray-900 text-white" : ""}`}>All</Link>
          {STATUSES.map((s) => <Link key={s} href={`?status=${s}`} className={`rounded border px-2 py-1 ${s === status ? "bg-gray-900 text-white" : ""}`}>{s.replace("_", " ")}</Link>)}
        </div>
        {list.map((p) => (
          <div key={p.id} className="space-y-2 rounded-2xl border border-gray-200/80 bg-white p-4 text-sm">
            <p><b>#{p.id}</b> · <Link href={`/dashboard/${p.business.id}/billing`} className="underline">{p.business.name}</Link> · <span className="capitalize">{p.plan}</span> ({p.kind}) · <b>{rupees(p.totalPaise)}</b> incl. {rupees(p.taxPaise)} GST
              · {p.method}{p.reference && ` ref ${p.reference}`} · <span className="rounded bg-gray-100 px-2">{p.status}</span> · {p.createdAt.toLocaleString("en-IN")}
              {by.get(p.createdById) && ` · by ${by.get(p.createdById)}`}</p>
            {p.failureReason && <p className="text-red-600">{p.failureReason}</p>}
            {p.refundedPaise > 0 && <p>Refunded {rupees(p.refundedPaise)}</p>}
            {p.invoice && <div className="flex items-center gap-3"><Link href={`/invoice/${p.invoice.number}`} className="underline">Invoice {p.invoice.number}</Link><Act action={resend} fields={{ id: p.id }} className="bg-gray-600">Re-send</Act></div>}
            {p.proof && <a href={photoUrl(p.proof)} target="_blank"><img src={photoUrl(p.proof, true)} alt="Payment proof" className="h-24 rounded border" /></a>}
            {p.status === "pending_approval" && <div className="flex flex-wrap gap-3">
              <Act action={review} fields={{ id: p.id, ok: 1 }} className="bg-green-700">Approve & activate</Act>
              <Act action={review} fields={{ id: p.id, ok: 0 }} ask="Reason to reject" className="bg-red-600">Reject</Act>
            </div>}
            {["paid", "partially_refunded"].includes(p.status) && <form action={doRefund} className="flex gap-1">
              <input type="hidden" name="id" value={p.id} />
              ₹<input name="amount" type="number" aria-label="Refund amount in rupees" min={1} step="0.01" max={(p.totalPaise - p.refundedPaise) / 100} defaultValue={(p.totalPaise - p.refundedPaise) / 100} className={`${i} w-28`} />
              <input name="reason" required maxLength={300} aria-label="Reason for refund" placeholder="Reason for refund" className={`${i} w-44`} />
              <button className="btn h-9 bg-gray-800 px-4 text-white hover:bg-gray-700">Refund</button>
            </form>}
          </div>
        ))}
        {!list.length && <p className="text-sm text-gray-500">No payments.</p>}
      </section>
    </main>
  );
}
