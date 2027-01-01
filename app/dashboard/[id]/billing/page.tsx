import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { buyerState, GRACE_DAYS, gstSplit, MANDATE_LIVE, quote, razorpayReady, rupees } from "@/lib/payments";
import { applyCoupon, describe, normalize } from "@/lib/coupons";
import { ensureCode, MAX_CREDITS, referralDiscount, REFERRAL_PCT } from "@/lib/referrals";
import { ownBusinesses, requireUser } from "@/lib/session";
import AutoRenew from "./AutoRenew";
import { enterReferral } from "./actions";
import PayButton from "./PayButton";
export const dynamic = "force-dynamic";
export const metadata = { title: "Billing", robots: { index: false, follow: false } };

const STATUS_LABEL: Record<string, string> = { created: "not completed", pending_approval: "awaiting approval", partially_refunded: "partly refunded", unapplied: "not applied, refund due" };

export default async function Billing({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; coupon?: string }> }) {
  const id = Number((await params).id);
  const user = await requireUser(`/dashboard/${id}/billing`);
  const b = await db.business.findFirst({ where: { id, ...ownBusinesses(user) }, include: { payments: { include: { invoice: true }, orderBy: { createdAt: "desc" } } } });
  if (!b) notFound(); // staff and strangers alike
  const [plans, { msg, coupon: couponIn }] = await Promise.all([db.plan.findMany({ orderBy: { sort: "asc" } }), searchParams]);
  const current = plans.find((p) => p.key === b.plan) ?? null, code = normalize(couponIn ?? "");
  // PAY-14: shown per plan, and again from scratch on the server when the order is created
  const applied = new Map<string, Awaited<ReturnType<typeof applyCoupon>>>();
  if (code) for (const p of plans) { const q = quote(b, p, current); if (!("error" in q)) applied.set(p.key, await applyCoupon(code, { businessId: b.id, planKey: p.key, amountPaise: q.amountPaise })); }
  const good = [...applied.values()].find((a) => "couponId" in a), bad = [...applied.values()].find((a) => "error" in a);
  const couponRow = code ? await db.coupon.findUnique({ where: { code } }) : null;
  // PAY-16
  const refCode = await ensureCode(b.id), refDisc = new Map<string, number>();
  const [earned, referredBy] = await Promise.all([db.referral.count({ where: { referrerId: b.id, status: "earned" } }), db.referral.findUnique({ where: { referredId: b.id } })]);
  const everPaid = b.payments.some((p) => ["paid", "partially_refunded", "refunded"].includes(p.status));
  for (const p of plans) { const q = quote(b, p, current); if (!("error" in q) && q.kind === "renewal") refDisc.set(p.key, (await referralDiscount(b.id, q.amountPaise)).discountPaise); }
  const exp = b.planExpiresAt, now = Date.now();
  const inGrace = exp && exp.getTime() < now;
  const daysLeft = exp ? Math.ceil((exp.getTime() - now) / 86400_000) : 0;

  return (
    <div className="space-y-10 py-10">
      <div className="space-y-3">
        <Link href={`/dashboard/${b.id}`} className="text-sm text-gray-500 hover:text-ink">← {b.name}</Link>
        <h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.035em] md:text-4xl">Plan & billing</h1>
      </div>
      {msg && <p className="notice">{msg}</p>}
      <div className={`rounded-[1.5rem] border p-6 ${inGrace ? "border-red-200 bg-red-50" : "border-gray-200/80 bg-white"}`}>
        <p className="eyebrow mb-1">Current plan</p>
        <p className="text-lg"><b className="text-2xl font-semibold tracking-tight capitalize">{b.plan}</b>
          {exp && !inGrace && <> · renews or ends on <b>{exp.toLocaleDateString("en-IN")}</b> ({daysLeft} days left)</>}</p>
        {/* PAY-06 */}
        {inGrace && <p className="text-sm text-red-700">Your plan ended on {exp!.toLocaleDateString("en-IN")}. Features stay on for a {GRACE_DAYS}-day grace period; after that the listing moves to Free. Renew below.</p>}
      </div>

      {/* PAY-15 */}
      {razorpayReady() && b.plan !== "free" && (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold tracking-tight">Auto-renewal</h2>
          <AutoRenew businessId={b.id} on={MANDATE_LIVE.includes(b.autoRenewStatus) && b.autoRenewPlan === b.plan} halted={b.autoRenewStatus === "halted"} />
        </section>
      )}

      {/* PAY-16 */}
      <section className="space-y-2 text-sm">
        <h2 className="text-xl font-semibold tracking-tight">Referrals</h2>
        <p>Your referral code: <b className="font-mono text-base">{refCode}</b>. When a new business enters it before its first plan and pays, you get {REFERRAL_PCT}% off a renewal (up to {MAX_CREDITS} credits at a time). Credits ready: <b>{earned}</b>.</p>
        {referredBy ? <p className="text-gray-600">A referral code is applied to this listing.</p> : !everPaid && (
          <form action={enterReferral} className="field max-w-xs"><input type="hidden" name="id" value={b.id} />
            <label htmlFor="ref" className="label">Referral code from another business <span className="font-normal text-gray-500">(optional, before your first plan)</span></label>
            <div className="flex gap-2"><input id="ref" name="code" maxLength={20} className="input font-mono uppercase" /><button className="btn h-10 border border-gray-300 bg-white px-4">Use</button></div></form>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold tracking-tight">Choose a plan</h2>
        <div className="field max-w-xs"><label htmlFor="gstin" className="label">GSTIN for the invoice <span className="font-normal text-gray-500">(optional)</span></label>
          <input id="gstin" maxLength={15} placeholder="05ABCDE1234F1Z5" className="input font-mono uppercase" /></div>
        <form className="field max-w-xs"><label htmlFor="coupon" className="label">Coupon code <span className="font-normal text-gray-500">(optional)</span></label>
          <div className="flex gap-2"><input id="coupon" name="coupon" defaultValue={code} maxLength={30} className="input font-mono uppercase" /><button className="btn h-10 border border-gray-300 bg-white px-4">Apply</button></div>
          {code && (good && couponRow ? <p className="hint text-pine-700">{code} applied: {describe(couponRow)}.</p> : <p role="alert" className="hint text-red-600">{bad && "error" in bad ? bad.error : "That code isn't valid."}</p>)}</form>
        {!razorpayReady() && <p className="notice">Online payment isn&apos;t switched on yet. Our team can take payment offline and activate your plan.</p>}
        <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(16rem,100%),1fr))]">
          {plans.filter((p) => p.pricePaise > 0).map((p) => {
            const q = quote(b, p, current);
            const a = applied.get(p.key), cdisc = a && "couponId" in a ? a.discountPaise : 0, disc = cdisc || (refDisc.get(p.key) ?? 0), net = "error" in q ? 0 : q.amountPaise - disc;
            const tax = "error" in q ? 0 : gstSplit(net, buyerState(null)).tax;
            return (
              <div key={p.key} className={`flex flex-col gap-4 rounded-[1.5rem] border bg-white p-6 ${p.key === b.plan ? "border-pine-600 ring-4 ring-pine-100" : "border-gray-200/80"}`}>
                <div className="flex items-center justify-between"><h3 className="font-semibold tracking-tight">{p.name}</h3>{p.key === b.plan && <span className="rounded-full bg-pine-50 px-2 py-0.5 text-xs font-medium text-pine-800">Current</span>}</div>
                <p><span className="font-mono text-2xl font-semibold tracking-tight">{rupees(p.pricePaise)}</span><span className="text-sm text-gray-500"> / {p.months} mo + GST</span></p>
                {"error" in q ? <p className="text-xs text-gray-500">{q.error}</p> : (
                  <>
                    <p className="flex-1 text-xs leading-relaxed text-gray-600">{q.kind === "upgrade" ? "Upgrade, pro-rated for your remaining term" : q.kind === "renewal" ? "Renewal: adds a full term after your current expiry" : "Starts today"}
                      <br />{disc > 0 && <><span className="font-mono text-gray-500 line-through">{rupees(q.amountPaise)}</span> <span className="font-mono">-{rupees(disc)} ({cdisc ? code : "referral credit"})</span><br /></>}<span className="font-mono">{rupees(net)} + {rupees(tax)} GST</span><br />Pay today <b className="font-mono text-ink">{rupees(net + tax)}</b></p>
                    {razorpayReady() && <PayButton businessId={b.id} plan={p.key} coupon={cdisc > 0 ? code : ""} label={q.kind === "renewal" ? "Renew" : q.kind === "upgrade" ? "Upgrade" : "Buy"} />}
                  </>
                )}
              </div>
            );
          })}
        </div>
        <p className="text-xs text-gray-500">GST is added on top at 18%. The amount shown assumes a Uttarakhand business; a GSTIN from another state is charged IGST instead, at the same total.</p>
      </section>

      {/* PAY-09 */}
      <section className="space-y-2">
        <h2 className="text-xl font-semibold tracking-tight">Payment history</h2>
        <div className="overflow-x-auto rounded-[1.5rem] border border-gray-200/80 bg-white"><table className="w-full text-sm [&_td]:px-4 [&_th]:px-4">
          <thead><tr className="border-b text-left text-xs tracking-wide text-gray-500 uppercase"><th className="py-3">Date</th><th>Plan</th><th>Amount</th><th>Method</th><th>Status</th><th>Invoice</th></tr></thead>
          <tbody>{b.payments.map((p) => (
            <tr key={p.id} className="border-b last:border-0">
              <td className="py-3">{p.createdAt.toLocaleDateString("en-IN")}</td><td className="capitalize">{p.plan} ({p.kind})</td>
              <td className="tabular-nums">{rupees(p.totalPaise)}{p.refundedPaise > 0 && <span className="text-gray-500"> ({rupees(p.refundedPaise)} refunded)</span>}</td>
              <td className="capitalize">{p.method}</td>
              <td>{STATUS_LABEL[p.status] ?? p.status}{p.failureReason && <span className="text-xs text-red-600"> · {p.failureReason}</span>}</td>
              <td>{p.invoice ? <Link href={`/invoice/${p.invoice.number}`} className="underline">{p.invoice.number}</Link> : "-"}</td>
            </tr>
          ))}</tbody>
        </table></div>
        {!b.payments.length && <p className="text-sm text-gray-500">No payments yet.</p>}
      </section>
    </div>
  );
}
