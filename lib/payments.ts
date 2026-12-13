import { createHmac, timingSafeEqual } from "node:crypto";
import type { Business, Plan } from "@prisma/client";
import { db } from "./db";
import { applyCoupon } from "./coupons";
import { sendSms } from "./notify";
import { notifyOwner } from "./inbox";
import { alertOwner } from "./notifications";
import { notifyReferrer, referralDiscount, settleReferrals } from "./referrals";
import { weeklySummary } from "./summary";
import { checkSocial } from "./social";
import { verificationJob } from "./verification";

export const GST_RATE = 18; // percent, added on top of the plan price (open question Q1 default)
export const GRACE_DAYS = 7; // PAY-06
export const MANDATE_LIVE = ["created", "authenticated", "active"]; // PAY-15: an auto-renewal mandate that will (or may) still charge
const DAY = 86400_000, MONTH = 30.44 * DAY;
const REMINDER_DAYS = [30, 15, 7, 1]; // PAY-05

export const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

// Seller details come from env (open question Q15). SAC 998366 = sale of internet advertising space; confirm with your CA.
export const seller = () => ({
  name: process.env.COMPANY_NAME || "YatraKhoj (set COMPANY_NAME)", gstin: process.env.COMPANY_GSTIN || "", address: process.env.COMPANY_ADDRESS || "",
  stateCode: process.env.COMPANY_STATE_CODE || "05", sac: process.env.INVOICE_SAC || "998366",
});

// ADM-11: company details and the invoice prefix an admin saved, falling back to the environment
export async function company(tx: Pick<typeof db, "setting"> = db) {
  const rows = await tx.setting.findMany({ where: { key: { startsWith: "company." } } }), get = (k: string) => rows.find((r) => r.key === `company.${k}`)?.value;
  const env = seller(), prefix = get("prefix");
  return { seller: { ...env, name: get("name") || env.name, gstin: get("gstin") || env.gstin, address: get("address") || env.address }, prefix: prefix && /^[A-Z]{1,4}$/.test(prefix) ? prefix : "YK" };
}

// Same state as the seller: CGST + SGST (9% + 9%). Otherwise IGST 18%. Tax rounds to the paisa; CGST takes the smaller half.
export function gstSplit(amountPaise: number, buyerStateCode: string) {
  const tax = Math.round((amountPaise * GST_RATE) / 100);
  if (buyerStateCode !== seller().stateCode) return { cgst: 0, sgst: 0, igst: tax, tax };
  const cgst = Math.floor(tax / 2);
  return { cgst, sgst: tax - cgst, igst: 0, tax };
}
// ponytail: every destination today is in Uttarakhand (05); add Destination.stateCode when the platform leaves the state
export const buyerState = (gstin?: string | null) => (gstin && GSTIN.test(gstin) ? gstin.slice(0, 2) : "05");

type Term = Pick<Business, "plan" | "planExpiresAt">;
export type Quote = { kind: "new" | "renewal" | "upgrade"; amountPaise: number } | { error: string };

type PlanTerm = Pick<Plan, "key" | "name" | "pricePaise" | "months" | "sort">;
export function quote(b: Term, target: PlanTerm, current: PlanTerm | null, now = Date.now()): Quote {
  if (target.pricePaise <= 0) return { error: "The free plan needs no payment." };
  const active = b.plan !== "free" && !!b.planExpiresAt && b.planExpiresAt.getTime() > now;
  if (!active) return { kind: "new", amountPaise: target.pricePaise };
  if (b.plan === target.key) return { kind: "renewal", amountPaise: target.pricePaise }; // extends from the current expiry
  const cur = current?.pricePaise ?? 0;
  if (target.pricePaise < cur) return { error: "Downgrades take effect at renewal: choose this plan once your current one ends." };
  // PAY-07: the price difference per month, for the months left in the current term (expiry stays the same)
  const monthsLeft = (b.planExpiresAt!.getTime() - now) / MONTH;
  return { kind: "upgrade", amountPaise: Math.max(100, Math.round(((target.pricePaise - cur) / target.months) * monthsLeft)) };
}

const addMonths = (d: Date, n: number) => { const x = new Date(d); x.setMonth(x.getMonth() + n); return x; };
export function newExpiry(b: Term, kind: string, months: number, now = new Date()) {
  if (kind === "upgrade" && b.planExpiresAt) return b.planExpiresAt;
  const base = kind === "renewal" && b.planExpiresAt && b.planExpiresAt > now ? b.planExpiresAt : now;
  return addMonths(base, months);
}

// Builds a payment row from a fresh quote; the amount is always computed here, never taken from the browser
export async function createPayment(businessId: number, planKey: string, method: string, createdById: number, gstin: string | null, extra: { reference?: string; proof?: string; coupon?: string } = {}) {
  const b = await db.business.findUniqueOrThrow({ where: { id: businessId } });
  const [target, current] = await Promise.all([db.plan.findUnique({ where: { key: planKey } }), db.plan.findUnique({ where: { key: b.plan } })]);
  if (!target) return { error: "Unknown plan." } as const;
  if (gstin && !GSTIN.test(gstin)) return { error: "That GSTIN doesn't look right." } as const;
  const q = quote(b, target, current);
  if ("error" in q) return q;
  // PAY-14: the discount is worked out here from the code, never taken from the browser; GST applies to the discounted amount
  let amountPaise = q.amountPaise, couponId: number | null = null, discountPaise = 0;
  if (extra.coupon?.trim()) {
    const c = await applyCoupon(extra.coupon, { businessId, planKey, amountPaise });
    if ("error" in c) return c;
    ({ couponId, discountPaise } = c); amountPaise -= discountPaise;
  }
  // PAY-16: a renewal with no coupon takes the referrer's unused credits
  let referralCredits = 0;
  if (!couponId && q.kind === "renewal") { const r = await referralDiscount(businessId, amountPaise); referralCredits = r.credits; discountPaise = r.discountPaise; amountPaise -= discountPaise; }
  const { tax } = gstSplit(amountPaise, buyerState(gstin));
  const payment = await db.payment.create({
    data: { businessId, plan: planKey, kind: q.kind, amountPaise, couponId, discountPaise, referralCredits, taxPaise: tax, totalPaise: amountPaise + tax, customerGstin: gstin, method, createdById, status: method === "razorpay" ? "created" : "pending_approval", reference: extra.reference, proof: extra.proof },
  });
  return { payment } as const;
}

const fy = (d: Date) => { const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return `${y % 100}${(y + 1) % 100}`; };

// PAY-03/04/08: the only way a plan becomes active. Idempotent: the webhook, the checkout callback and the daily
// reconciliation can all call it for the same payment; only the first one activates and issues an invoice.
export async function activate(paymentId: number, set: { razorpayPaymentId?: string; approvedById?: number } = {}) {
  const issued = await db.$transaction(async (tx) => {
    const claimed = await tx.payment.updateMany({ where: { id: paymentId, status: { in: ["created", "failed", "pending_approval"] } }, data: { ...set, status: "paid", paidAt: new Date(), failureReason: null } });
    if (!claimed.count) return null;
    const p = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { business: true } });
    const plan = await tx.plan.findUniqueOrThrow({ where: { key: p.plan } });
    const b = p.business, now = new Date();
    await tx.business.update({ where: { id: b.id }, data: { plan: p.plan, planExpiresAt: newExpiry(b, p.kind, plan.months, now), remindersSent: "" } });
    await settleReferrals(tx, p); // PAY-16
    await tx.prospect.updateMany({ where: { businessId: b.id, stage: { not: "paid" } }, data: { stage: "paid", followUpAt: null } }); // CRM-02: Paid is set here, never by hand

    const state = buyerState(p.customerGstin), split = gstSplit(p.amountPaise, state), co = await company(tx);
    const inv = await tx.invoice.create({ data: { number: `tmp-${p.id}`, paymentId: p.id, data: "{}" } });
    const number = `${co.prefix}${fy(now)}-${String(inv.id).padStart(6, "0")}`; // sequential, unique, at most 15 characters; issued numbers never change
    const data = {
      seller: co.seller, buyer: { name: b.name, owner: b.ownerName, address: b.address, gstin: p.customerGstin, stateCode: state },
      line: { description: `${plan.name} listing plan, ${p.kind === "upgrade" ? "upgrade for the rest of the current term" : `${plan.months} months`}`, sac: seller().sac, taxable: p.amountPaise },
      ...(p.couponId ? { discount: { code: (await tx.coupon.findUnique({ where: { id: p.couponId } }))?.code ?? "", paise: p.discountPaise } } : p.referralCredits ? { discount: { code: "REFERRAL", paise: p.discountPaise } } : {}),
      ...split, total: p.totalPaise, method: p.method, reference: set.razorpayPaymentId ?? p.razorpayPaymentId ?? p.reference,
    };
    return tx.invoice.update({ where: { id: inv.id }, data: { number, data: JSON.stringify(data) } });
  });
  if (issued) {
    notifyReferrer(paymentId).catch(() => {}); // PAY-16: never holds up the payment
    // PAY-08: the invoice goes to the owner's confirmed email
    db.payment.findUniqueOrThrow({ where: { id: paymentId } }).then((p) => alertOwner(p.businessId, "invoice", issued.number, undefined,
      { title: `Invoice ${issued.number}`, body: `Your ${p.plan} plan is active. Invoice ${issued.number} is ready to download.`, url: `/invoice/${issued.number}/pdf` })).catch(() => {});
  }
  return issued;
}

// --- Razorpay, over plain fetch -------------------------------------------------------------
export const razorpayKeyId = () => process.env.RAZORPAY_KEY_ID ?? "";
export const razorpayReady = () => !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

export async function rzp<T = Record<string, unknown>>(path: string, body?: object): Promise<T> {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const r = await fetch(`https://api.razorpay.com/v1${path}`, { method: body ? "POST" : "GET", headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(j?.error?.description ?? `Razorpay error ${r.status}`);
  return j as T;
}

const hmac = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("hex");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const verifyCheckout = (orderId: string, paymentId: string, signature: string) =>
  !!process.env.RAZORPAY_KEY_SECRET && same(hmac(process.env.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`), signature);
export const verifyWebhook = (rawBody: string, signature: string | null) =>
  !!process.env.RAZORPAY_WEBHOOK_SECRET && !!signature && same(hmac(process.env.RAZORPAY_WEBHOOK_SECRET, rawBody), signature);

type RzpPayment = { id: string; order_id: string; status: string; error_description?: string };

// PAY-11: full refund drops the business to Free; a partial refund keeps the plan
export async function failPayment(where: { id: number } | { razorpayOrderId: string }, reason: string) {
  const p = await db.payment.findUnique({ where });
  if (!p) return;
  const why = reason.slice(0, 200) || "Payment failed";
  const changed = await db.payment.updateMany({ where: { id: p.id, status: "created" }, data: { status: "failed", failureReason: why } });
  if (!changed.count) return;
  const href = `/dashboard/${p.businessId}/billing`, text = `Your payment for the ${p.plan} plan didn't go through: ${why}. Your plan is unchanged; you can try again.`;
  await notifyOwner(p.businessId, text, href);
  await alertOwner(p.businessId, "payment_failed", String(p.id), undefined, { title: "Payment failed", body: text, url: href });
}

export async function refund(paymentId: number, amountPaise: number) {
  const p = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
  if (!["paid", "partially_refunded"].includes(p.status)) throw new Error("Only paid payments can be refunded.");
  if (amountPaise < 100 || amountPaise > p.totalPaise - p.refundedPaise) throw new Error("Refund must be between ₹1 and the amount not yet refunded.");
  if (p.method === "razorpay") await rzp(`/payments/${p.razorpayPaymentId}/refund`, { amount: amountPaise, notes: { paymentId: String(p.id) } });
  // offline payments are refunded outside the platform; this records it
  const refundedPaise = p.refundedPaise + amountPaise, full = refundedPaise >= p.totalPaise;
  await db.$transaction([
    db.payment.update({ where: { id: p.id }, data: { refundedPaise, status: full ? "refunded" : "partially_refunded" } }),
    ...(full ? [db.business.update({ where: { id: p.businessId }, data: { plan: "free", planExpiresAt: null, remindersSent: "" } }), db.referral.updateMany({ where: { referredId: p.businessId, status: "earned" }, data: { status: "void" } })] : []),
  ]);
}

// --- daily job: reminders, expiry after grace, reconciliation (PAY-05, PAY-06, PAY-10) ---------
export async function dailyJob(now = new Date()) {
  await db.hit.deleteMany({ where: { at: { lt: new Date(now.getTime() - 31 * DAY) } } });
  const log: string[] = [...(await checkSocial()), ...(await verificationJob(now)), ...(await weeklySummary(now))]; // SOC-04, VER-09/10, ANL-07
  const paid = await db.business.findMany({ where: { plan: { not: "free" }, planExpiresAt: { not: null } } });
  for (const b of paid) {
    const exp = b.planExpiresAt!, daysLeft = Math.ceil((exp.getTime() - now.getTime()) / DAY);
    if (exp.getTime() + GRACE_DAYS * DAY < now.getTime()) {
      await db.business.update({ where: { id: b.id }, data: { plan: "free", planExpiresAt: null, remindersSent: "" } });
      log.push(`expired business:${b.id}`);
      continue;
    }
    // one message per run: the nearest threshold reached; skipped thresholds (job didn't run) are marked sent too
    const sent = b.remindersSent.split(",").filter(Boolean).map(Number);
    const due = REMINDER_DAYS.filter((d) => daysLeft <= d && !sent.includes(d));
    // PAY-15: while a mandate will charge on the expiry date, "renew now" reminders would only confuse; a halted one falls back to them
    if (daysLeft > 0 && due.length && !MANDATE_LIVE.includes(b.autoRenewStatus)) {
      try {
        await sendSms(b.whatsapp.slice(2), "renewal", b.plan, b.name, daysLeft, b.id);
        await alertOwner(b.id, "renewal", `${b.id}:${b.planExpiresAt!.getTime()}:${daysLeft}`, { template: "yk_renewal", vars: [b.plan, b.name, daysLeft, b.id] }, { title: "Plan ending soon", body: `${b.name}: ${daysLeft} day(s) left`, url: `/dashboard/${b.id}/billing` });
        await db.business.update({ where: { id: b.id }, data: { remindersSent: [...sent, ...due].join(",") } });
        log.push(`reminded business:${b.id} (${daysLeft}d)`);
      } catch (e) { log.push(`reminder failed business:${b.id}: ${(e as Error).message}`); } // not marked sent, retried tomorrow
    }
  }
  if (razorpayReady()) {
    // a payment captured at Razorpay whose webhook never arrived still gets activated
    const open = await db.payment.findMany({ where: { method: "razorpay", status: { in: ["created", "failed"] }, razorpayOrderId: { not: null }, createdAt: { gt: new Date(now.getTime() - 7 * DAY), lt: new Date(now.getTime() - 10 * 60_000) } } });
    for (const p of open) {
      try {
        const { items } = await rzp<{ items: RzpPayment[] }>(`/orders/${p.razorpayOrderId}/payments`);
        const ok = items.find((i) => i.status === "captured");
        if (ok && (await activate(p.id, { razorpayPaymentId: ok.id }))) log.push(`reconciled payment:${p.id}`);
      } catch (e) { log.push(`reconcile failed payment:${p.id}: ${(e as Error).message}`); }
    }
  }
  return log;
}
