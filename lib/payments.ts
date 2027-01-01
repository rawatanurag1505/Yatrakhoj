import { createHmac, timingSafeEqual } from "node:crypto";
import type { Business, Plan, Payment, Prisma } from "@prisma/client";
import { db } from "./db";
import { applyCoupon } from "./coupons";
import { sendSms } from "./notify";
import { notifyOwner } from "./inbox";
import { tellAdmins } from "./settings";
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
    data: { businessId, plan: planKey, kind: q.kind, quotedPlan: b.plan, quotedExpiresAt: b.planExpiresAt, amountPaise, couponId, discountPaise, referralCredits, taxPaise: tax, totalPaise: amountPaise + tax, customerGstin: gstin, method, createdById, status: method === "razorpay" ? "created" : "pending_approval", reference: extra.reference, proof: extra.proof },
  });
  return { payment } as const;
}

const fy = (d: Date) => { const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return `${y % 100}${(y + 1) % 100}`; };

// Why a paid order can no longer be applied as priced, or null. Unpaid orders stay payable at Razorpay, so this is checked when
// the money arrives: an upgrade is for one particular term, and a coupon or referral credit may have been spent since.
async function outdated(tx: Prisma.TransactionClient, p: Payment, b: Term) {
  if (p.kind === "upgrade" && (b.plan !== p.quotedPlan || b.planExpiresAt?.getTime() !== p.quotedExpiresAt?.getTime() || !b.planExpiresAt || b.planExpiresAt < new Date()))
    return "The plan changed after this upgrade was priced.";
  if (p.couponId) {
    await tx.coupon.updateMany({ where: { id: p.couponId }, data: { id: p.couponId } }); // row lock: two orders can't both take the last use
    const c = await tx.coupon.findUnique({ where: { id: p.couponId } });
    const used = { couponId: p.couponId, id: { not: p.id }, status: { in: ["paid", "partially_refunded", "refunded"] } };
    if (!c?.enabled || (await tx.payment.count({ where: { ...used, businessId: p.businessId } })) || (c.maxUses != null && (await tx.payment.count({ where: used })) >= c.maxUses))
      return "The discount code on this order is no longer available.";
  }
  if (p.referralCredits > (await tx.referral.count({ where: { referrerId: p.businessId, status: "earned" } }))) return "The referral credit on this order was already used.";
  return null;
}

// PAY-03/04/08: the only way a plan becomes active. Idempotent: the webhook, the checkout callback and the daily
// reconciliation can all call it for the same payment; only the first one activates and issues an invoice.
export async function activate(paymentId: number, set: { razorpayPaymentId?: string; approvedById?: number } = {}) {
  let unapplied: number | null = null; // the business, when the money arrived but couldn't be applied
  const issued = await db.$transaction(async (tx) => {
    const claimed = await tx.payment.updateMany({ where: { id: paymentId, status: { in: set.approvedById ? ["pending_approval"] : ["created", "failed", "pending_approval"] } }, data: { ...set, status: "paid", paidAt: new Date(), failureReason: null } });
    if (!claimed.count) return null;
    const p = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    const plan = await tx.plan.findUniqueOrThrow({ where: { key: p.plan } });
    await tx.business.updateMany({ where: { id: p.businessId }, data: { id: p.businessId } }); // row lock: one activation per business at a time
    const b = await tx.business.findUniqueOrThrow({ where: { id: p.businessId } }), now = new Date();
    const why = await outdated(tx, p, b);
    if (why) { // the money is kept on record for an admin to refund; the plan doesn't change
      await tx.payment.update({ where: { id: p.id }, data: { status: "unapplied", failureReason: `${why} Paid but not applied: refund it.` } });
      unapplied = p.businessId;
      return null;
    }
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
  if (unapplied) { // only the call that claimed the payment gets here, so this is said once
    await tellAdmins("payment", `Payment #${paymentId} was received but not applied. Refund it.`, "/admin/payments?status=unapplied");
    await notifyOwner(unapplied, "We received your payment, but the order's price was out of date, so your plan is unchanged. We'll refund it.", `/dashboard/${unapplied}/billing`);
  }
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
  if (!r.ok) throw Object.assign(new Error(j?.error?.description ?? `Razorpay error ${r.status}`), { status: r.status });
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

// R1/R2: the amount is written down before Razorpay is asked, so two refunds can't both pay out and a crash can't lose one.
export async function refund(paymentId: number, amountPaise: number) {
  const p = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
  if (!["paid", "partially_refunded", "unapplied"].includes(p.status)) throw new Error("Only paid payments can be refunded.");
  const left = p.totalPaise - p.refundedPaise;
  if (!Number.isInteger(amountPaise) || amountPaise < 100 || amountPaise > left) throw new Error("Refund must be between ₹1 and the amount not yet refunded.");
  if (p.status === "unapplied" && amountPaise !== left) throw new Error("This payment was never applied: refund the full amount.");
  const claimed = await db.payment.updateMany({ where: { id: p.id, status: p.status, refundedPaise: p.refundedPaise }, data: { refundedPaise: p.refundedPaise + amountPaise } });
  if (!claimed.count) throw new Error("Another refund of this payment just ran. Check the amount and try again.");
  // offline payments are refunded outside the platform; this records it
  if (p.method === "razorpay") {
    try { await rzp(`/payments/${p.razorpayPaymentId}/refund`, { amount: amountPaise, notes: { paymentId: String(p.id) } }); }
    catch (e) {
      const status = (e as { status?: number }).status;
      if (status && status >= 400 && status < 500) { // a clear refusal: nothing was paid out
        await db.payment.update({ where: { id: p.id }, data: { refundedPaise: { decrement: amountPaise } } });
        throw e;
      }
      throw new Error("Razorpay didn't confirm the refund. The amount is held here so it can't be paid twice: check the payment in the Razorpay dashboard, and refund it there if it's missing.");
    }
  }
  await settleRefund(p.id, p.refundedPaise + amountPaise);
}

// What a refund changes. `confirmedPaise` is how much has really gone back; a second call for the same money changes nothing.
// ponytail: a second partial refund started while the first is still at Razorpay counts the first as confirmed.
export async function settleRefund(paymentId: number, confirmedPaise: number) {
  const after = await db.$transaction(async (tx) => {
    const p = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    const full = confirmedPaise >= p.totalPaise;
    if (p.status === "unapplied") { // it never changed the plan, and must not count as a used coupon or a first purchase
      if (full) await tx.payment.updateMany({ where: { id: p.id, status: "unapplied" }, data: { status: "rejected" } });
      return null;
    }
    if (!["paid", "partially_refunded"].includes(p.status) || confirmedPaise <= 0) return null;
    const moved = await tx.payment.updateMany({ // a partial settle may have moved paid -> partially_refunded since the read; that mustn't drop a full refund
      where: { id: p.id, status: full ? { in: ["paid", "partially_refunded"] } : p.status }, data: { status: full ? "refunded" : "partially_refunded" } });
    if (!moved.count || !full) return null; // PAY-11: a partial refund keeps the plan

    await tx.business.updateMany({ where: { id: p.businessId }, data: { id: p.businessId } }); // row lock
    const b = await tx.business.findUniqueOrThrow({ where: { id: p.businessId } });
    const next = await planWithout(tx, p, b);
    if (next) await tx.business.update({ where: { id: b.id }, data: { ...next, remindersSent: "" } });

    // referral credits this payment spent come back; the referrer loses an unused one only if nothing else was ever kept
    await tx.referral.updateMany({ where: { usedPaymentId: p.id, status: "used" }, data: { status: "earned", usedPaymentId: null } });
    if (!(await tx.payment.count({ where: { businessId: b.id, status: { in: ["paid", "partially_refunded"] } } })))
      await tx.referral.updateMany({ where: { referredId: b.id, status: "earned" }, data: { status: "void" } });

    const autoCharge = !!p.reference?.startsWith("auto-renewal");
    return {
      businessId: b.id,
      stopMandate: MANDATE_LIVE.includes(b.autoRenewStatus) && (autoCharge || (next?.plan ?? b.plan) !== b.autoRenewPlan),
      checkPlan: p.kind === "upgrade" && b.plan === p.plan && !next,
    };
  });
  if (!after) return;
  const href = `/dashboard/${after.businessId}/billing`;
  if (after.checkPlan) await tellAdmins("payment", `Upgrade payment #${paymentId} was refunded, but the earlier plan couldn't be restored automatically. Check the plan.`, href);
  if (after.stopMandate) {
    try { await (await import("./autorenew")).stopAutoRenew(after.businessId); }
    catch (e) {
      console.error("auto-renewal not cancelled", e);
      await tellAdmins("payment", `Payment #${paymentId} was refunded but auto-renewal could not be cancelled. Cancel it in Razorpay.`, href);
    }
  }
}

// R3: only what the refunded payment bought is taken away. null = leave the plan as it is.
async function planWithout(tx: Prisma.TransactionClient, p: Payment, b: Business) {
  const now = new Date();
  if (b.plan === "free" || !b.planExpiresAt) return null;
  if (p.kind === "upgrade") {
    if (b.plan !== p.plan || !p.quotedPlan) return null;
    // the upgraded plan has since been renewed and paid for: that stays
    const renewed = await tx.payment.count({ where: { businessId: b.id, plan: p.plan, kind: { not: "upgrade" }, status: { in: ["paid", "partially_refunded"] }, paidAt: { gt: p.paidAt ?? p.createdAt } } });
    return renewed ? null : { plan: p.quotedPlan, planExpiresAt: b.planExpiresAt };
  }

  const months = new Map((await tx.plan.findMany()).map((x) => [x.key, x.months]));
  let end = addMonths(b.planExpiresAt, -(months.get(p.plan) ?? 12)), plan = b.plan;
  // another payment that is still paid may cover more on its own (a duplicate purchase, or this one had already run out)
  const kept = await tx.payment.findMany({ where: { businessId: b.id, id: { not: p.id }, kind: { not: "upgrade" }, status: { in: ["paid", "partially_refunded"] }, paidAt: { not: null } } });
  for (const o of kept) {
    const own = addMonths(o.paidAt!, months.get(o.plan) ?? 12), capped = own > b.planExpiresAt ? b.planExpiresAt : own;
    if (capped > end) { end = capped; if (b.plan === p.plan) plan = o.plan; }
  }
  return end > now ? { plan, planExpiresAt: end } : { plan: "free", planExpiresAt: null };
}

// Refunds made or finished at Razorpay (dashboard, or one we never heard back about). amount_refunded is the running total.
export async function handleRefundEvent(event: string, pay?: { id: string; amount_refunded?: number }) {
  const p = pay && (await db.payment.findUnique({ where: { razorpayPaymentId: pay.id } }));
  if (!p) return { ignored: "unknown payment" };
  if (event === "refund.failed") {
    await tellAdmins("payment", `A refund of payment #${p.id} failed at Razorpay. Check it there.`, "/admin/payments");
    return { ok: true };
  }
  const total = Math.min(pay.amount_refunded ?? 0, p.totalPaise);
  if (!total) return { ignored: "no amount" };
  await db.payment.updateMany({ where: { id: p.id, refundedPaise: { lt: total }, status: { in: ["paid", "partially_refunded", "unapplied"] } }, data: { refundedPaise: total } });
  await settleRefund(p.id, total);
  return { ok: true };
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
