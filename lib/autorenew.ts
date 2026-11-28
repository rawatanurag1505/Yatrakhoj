// PAY-15: opt-in automatic renewal through a Razorpay Subscription (cards, UPI AutoPay). Razorpay holds the mandate, sends the
// pre-debit notice and does the charging; we only start/cancel it and turn each "subscription.charged" into a normal renewal
// (same activate() as any payment, so invoice, expiry and CRM all follow). Renewals are charged at the list price, no coupon.
// ponytail: the mandate is tied to the plan it was set up on; buying a different plan cancels it (see createOrder). Sales-recorded
// offline payments for another plan don't, and Razorpay's 10-cycle cap means it must be switched on again after that many terms.
import { db } from "./db";
import { activate, GST_RATE, MANDATE_LIVE as ACTIVE, razorpayKeyId, rzp } from "./payments";

const DAY = 86400_000;

export const renewalTotal = (pricePaise: number) => pricePaise + Math.round((pricePaise * GST_RATE) / 100);

export async function startAutoRenew(businessId: number) {
  const b = await db.business.findUniqueOrThrow({ where: { id: businessId } });
  if (b.plan === "free") return { error: "Buy a plan first, then turn on auto-renewal." } as const;
  if (ACTIVE.includes(b.autoRenewStatus) && b.autoRenewPlan === b.plan) return { error: "Auto-renewal is already on." } as const;
  const plan = await db.plan.findUniqueOrThrow({ where: { key: b.plan } });
  const startAt = Math.max(b.planExpiresAt?.getTime() ?? 0, Date.now() + DAY); // first charge on the expiry date, never in the past
  // a fresh Razorpay plan per mandate, so a later price change never alters an existing mandate
  const rp = await rzp<{ id: string }>("/plans", { period: "monthly", interval: plan.months, item: { name: `YatraKhoj ${plan.name}`, amount: renewalTotal(plan.pricePaise), currency: "INR" } });
  const sub = await rzp<{ id: string }>("/subscriptions", { plan_id: rp.id, total_count: Math.max(1, Math.floor(120 / plan.months)), start_at: Math.floor(startAt / 1000), customer_notify: 1, notes: { businessId: String(b.id), plan: b.plan } });
  await db.business.update({ where: { id: b.id }, data: { autoRenewSubId: sub.id, autoRenewPlan: b.plan, autoRenewStatus: "created" } });
  return { keyId: razorpayKeyId(), subscriptionId: sub.id, name: b.name } as const;
}

export async function stopAutoRenew(businessId: number) {
  const b = await db.business.findUniqueOrThrow({ where: { id: businessId } });
  if (b.autoRenewSubId && ACTIVE.includes(b.autoRenewStatus)) {
    try { await rzp(`/subscriptions/${b.autoRenewSubId}/cancel`, { cancel_at_cycle_end: 0 }); }
    catch (e) { if (!/cancel|already|state/i.test((e as Error).message)) throw e; } // already ended at Razorpay: just clear it here
  }
  await db.business.update({ where: { id: b.id }, data: { autoRenewStatus: "cancelled" } });
}

type Ev = { event: string; payload?: { subscription?: { entity?: { id: string } }; payment?: { entity?: { id: string; amount: number; status?: string } } } };
const STATUS: Record<string, string> = { "subscription.authenticated": "authenticated", "subscription.activated": "active", "subscription.charged": "active",
  "subscription.halted": "halted", "subscription.cancelled": "cancelled", "subscription.completed": "completed", "subscription.paused": "halted" };

// Webhook side (signature already verified by the route). Idempotent: Razorpay retries, and a payment id is only ever recorded once.
export async function handleSubscriptionEvent(ev: Ev) {
  const subId = ev.payload?.subscription?.entity?.id, status = STATUS[ev.event];
  if (!subId || !status) return { ignored: ev.event };
  const b = await db.business.findUnique({ where: { autoRenewSubId: subId } });
  if (!b) return { ignored: "unknown subscription" };
  // a late event for a mandate we've already cancelled must not bring it back
  if (b.autoRenewStatus !== "cancelled" || status === "cancelled") await db.business.update({ where: { id: b.id }, data: { autoRenewStatus: status } });
  const pay = ev.payload?.payment?.entity;
  if (ev.event !== "subscription.charged" || !pay) return { ok: true };
  if (await db.payment.findUnique({ where: { razorpayPaymentId: pay.id } })) return { ok: true, duplicate: true };
  const plan = await db.plan.findUnique({ where: { key: b.autoRenewPlan ?? "" } });
  if (!plan) return { ignored: "unknown plan" };
  // the amount actually charged is the truth; it equals today's list price unless the price changed after opt-in
  const total = pay.amount, amountPaise = total === renewalTotal(plan.pricePaise) ? plan.pricePaise : Math.round((total * 100) / (100 + GST_RATE));
  let id: number;
  try {
    ({ id } = await db.payment.create({ data: { businessId: b.id, plan: plan.key, kind: "renewal", amountPaise, taxPaise: total - amountPaise, totalPaise: total, method: "razorpay", status: "created", createdById: 0, razorpayPaymentId: pay.id, reference: `auto-renewal ${subId}` } }));
  } catch (e) { if ((e as { code?: string }).code === "P2002") return { ok: true, duplicate: true }; throw e; } // two deliveries raced
  await activate(id, { razorpayPaymentId: pay.id });
  return { ok: true, paymentId: id };
}
