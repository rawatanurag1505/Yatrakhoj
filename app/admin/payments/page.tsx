import { Buildings } from "@phosphor-icons/react/dist/ssr";
import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import Section from "@/components/Section";
import StatusPill from "@/components/StatusPill";
import { planLimits } from "@/lib/limits";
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

const STATUSES = ["pending_approval", "paid", "created", "failed", "rejected", "refunded", "partially_refunded", "unapplied"];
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
    if (!(await activate(id, { approvedById: admin.id }))) {
      const p = await db.payment.findUnique({ where: { id } });
      return back(p?.status === "unapplied" ? p.failureReason! : "That payment was already handled.");
    }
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
  const co = await company();
  const limits = await Promise.all(plans.map((p) => planLimits(p.key))); // what applies now, built-in where the box is empty
  return (
    <main className="space-y-6">
      <PageHeader title="Payments" sub="Plan prices, invoices and every payment taken or recorded.">
        <Drawer label="Company details" title="Company details on invoices" icon={<Buildings size={16} />}>
          <form action={saveCompany} className="space-y-4">
            <label className="label">Legal name<input name="name" maxLength={100} defaultValue={co.seller.name} className="input" /></label>
            <label className="label">GSTIN<input name="gstin" maxLength={15} defaultValue={co.seller.gstin} className="input font-mono uppercase" /></label>
            <label className="label">Address<input name="address" maxLength={300} defaultValue={co.seller.address} className="input" /></label>
            <label className="label">Invoice number prefix (1 to 4 letters)<input name="prefix" maxLength={4} defaultValue={co.prefix} className="input font-mono uppercase" /></label>
            <p className="hint">Only invoices issued from now on use these.</p>
            <button className="btn-primary h-11 w-full">Save</button></form>
        </Drawer>
      </PageHeader>
      {sp.msg && <p role="status" className="notice">{sp.msg}</p>}

      <Section title="Plans" sub="Prices are before GST. Payments already made keep the amount they were quoted.">
        {plans.map((p, i) => (
          <div key={p.key} className="grid items-center gap-x-6 gap-y-2 py-3 sm:grid-cols-[8rem_11rem_minmax(0,1fr)_auto]">
            <b className="text-pine-900">{p.name}</b>
            <p>{p.key === "free" ? <span className="text-gray-500">No charge</span> : <><span className="font-mono text-base font-semibold">{rupees(p.pricePaise)}</span> <span className="text-gray-500">/ {p.months} months</span></>}</p>
            <p className="text-gray-600"><span className="font-mono">{limits[i].photos}</span> photos · <span className="font-mono">{limits[i].videos}</span> videos · <span className="font-mono">{limits[i].faqs}</span> FAQs</p>
            <Drawer label="Edit" ariaLabel={`Edit the ${p.name} plan`} title={`${p.name} plan`}>
              <form action={setPrice} className="grid grid-cols-2 gap-4">
                <input type="hidden" name="key" value={p.key} />
                {p.key !== "free" && <>
                  <label className="label">Price in ₹<input name="price" type="number" min={0} step="0.01" defaultValue={p.pricePaise / 100} className="input" /></label>
                  <label className="label">For how many months<input name="months" type="number" min={1} max={36} defaultValue={p.months} className="input" /></label>
                </>}
                {([["photos", "Photos"], ["videos", "Videos"], ["faqs", "FAQs"]] as const).map(([k, label]) => <label key={k} className="label">{label}<input name={k} type="number" min={0} max={1000} defaultValue={p[k] ?? ""} placeholder={`Built-in ${limits[i][k]}`} className="input" /></label>)}
                <p className="hint col-span-2">Leave a limit empty to use the built-in one.</p>
                <button className="btn-primary col-span-2 h-11">Save</button>
              </form>
            </Drawer>
          </div>
        ))}
      </Section>

      <nav aria-label="Status" className="flex max-w-full overflow-x-auto rounded-xl bg-gray-100 p-1 text-sm">
        {[undefined, ...STATUSES].map((s) => (
          <Link key={s ?? "all"} href={s ? `?status=${s}` : "/admin/payments"} aria-current={s === status ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 whitespace-nowrap first-letter:uppercase ${s === status ? "bg-white font-semibold text-pine-900 shadow-sm" : "text-gray-600 hover:text-pine-900"}`}>{s?.replace("_", " ") ?? "All"}</Link>
        ))}
      </nav>
      <Section title="Payments" count={list.length} empty={status ? "No payments with this status." : "No payments yet. Online payments and the ones sales record offline appear here."}>
        {list.map((p) => (
          <div key={p.id} className="grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
            <div className="min-w-0 space-y-1">
              <p className="flex flex-wrap items-center gap-2"><Link href={`/dashboard/${p.business.id}/billing`} className="font-semibold text-pine-900 hover:underline">{p.business.name}</Link><StatusPill status={p.status} /></p>
              <p className="text-gray-600"><span className="font-mono">#{p.id}</span> · <span className="capitalize">{p.plan}</span> ({p.kind}) · {p.method}{p.reference && ` ref ${p.reference}`} · {p.createdAt.toLocaleString("en-IN")}{by.get(p.createdById) && ` · by ${by.get(p.createdById)}`}</p>
              {p.failureReason && <p className="text-red-700">{p.failureReason}</p>}
              {p.proof && <a href={photoUrl(p.proof)} target="_blank"><img src={photoUrl(p.proof, true)} alt="Payment proof" className="h-20 rounded-lg border border-gray-200" /></a>}
              {p.invoice && <div className="flex flex-wrap items-center gap-3"><Link href={`/invoice/${p.invoice.number}`} className="font-mono underline">Invoice {p.invoice.number}</Link><Act action={resend} fields={{ id: p.id }}>Re-send</Act></div>}
            </div>
            <div className="space-y-2 md:text-right">
              <p><span className="font-mono text-base font-semibold">{rupees(p.totalPaise)}</span><span className="block text-xs text-gray-500">incl. {rupees(p.taxPaise)} GST{p.refundedPaise > 0 && ` · refunded ${rupees(p.refundedPaise)}`}</span></p>
              {p.status === "pending_approval" && <div className="flex flex-wrap items-start gap-2 md:justify-end">
                <Act action={review} fields={{ id: p.id, ok: 1 }} tone="go">Approve and activate</Act>
                <Act action={review} fields={{ id: p.id, ok: 0 }} ask="Reason to reject" tone="danger">Reject</Act>
              </div>}
              {["paid", "partially_refunded", "unapplied"].includes(p.status) && <Drawer label="Refund" ariaLabel={`Refund payment ${p.id}`} title={`Refund payment #${p.id}`}>
                <form action={doRefund} data-nodraft className="space-y-4">
                  <input type="hidden" name="id" value={p.id} />
                  <label className="label">Amount in ₹<input name="amount" type="number" min={1} step="0.01" max={(p.totalPaise - p.refundedPaise) / 100} defaultValue={(p.totalPaise - p.refundedPaise) / 100} className="input" /></label>
                  <label className="label">Reason<input name="reason" required maxLength={300} className="input" /></label>
                  <button className="btn-primary h-11 w-full">Refund</button>
                </form>
              </Drawer>}
            </div>
          </div>
        ))}
      </Section>
    </main>
  );
}
