"use server";
import { startAutoRenew, stopAutoRenew } from "@/lib/autorenew";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { activate, createPayment, failPayment, razorpayKeyId, razorpayReady, rzp, verifyCheckout } from "@/lib/payments";
import { applyReferralCode } from "@/lib/referrals";
import { currentUser, ownBusinesses } from "@/lib/session";

// Billing is owner-only (RBAC-06): ownBusinesses(user) without a permission excludes staff
async function ownedBusiness(id: number) {
  const user = await currentUser();
  const b = user && (await db.business.findFirst({ where: { id, ...ownBusinesses(user) } }));
  return b ? { user: user!, b } : null;
}

export async function createOrder(businessId: number, plan: string, gstin: string, coupon = "") {
  const o = await ownedBusiness(businessId);
  if (!o) return { error: "Not allowed." };
  if (!razorpayReady()) return { error: "Online payments aren't set up yet. Contact YatraKhoj to pay offline." };
  if (o.b.autoRenewPlan && o.b.autoRenewPlan !== plan) await stopAutoRenew(businessId).catch(() => {}); // PAY-15: a mandate is for one plan
  const r = await createPayment(businessId, plan, "razorpay", o.user.id, gstin.trim().toUpperCase() || null, { coupon });
  if ("error" in r) return { error: r.error };
  const order = await rzp<{ id: string }>("/orders", { amount: r.payment.totalPaise, currency: "INR", receipt: `pay_${r.payment.id}`, notes: { paymentId: String(r.payment.id), businessId: String(businessId) } });
  await db.payment.update({ where: { id: r.payment.id }, data: { razorpayOrderId: order.id } });
  return { keyId: razorpayKeyId(), orderId: order.id, amount: r.payment.totalPaise, name: o.b.name, mobile: o.user.mobile };
}

// Checkout's success callback is NOT trusted on its own (PAY-03): the signature is checked and the payment status is
// fetched from Razorpay before activating. The webhook does the same independently; activate() makes them idempotent.
export async function confirmPayment(orderId: string, paymentId: string, signature: string) {
  if (!verifyCheckout(orderId, paymentId, signature)) return { error: "Payment could not be verified." };
  const p = await db.payment.findUnique({ where: { razorpayOrderId: orderId } });
  if (!p) return { error: "Unknown order." };
  const rp = await rzp<{ status: string; order_id: string }>(`/payments/${paymentId}`);
  if (rp.order_id !== orderId) return { error: "Payment does not match the order." };
  if (rp.status !== "captured") return { pending: true }; // authorised but not captured yet: the webhook will finish it
  if (!(await activate(p.id, { razorpayPaymentId: paymentId })) && (await db.payment.findUnique({ where: { id: p.id } }))?.status === "unapplied")
    return { error: "We received your payment, but this order's price was out of date, so your plan is unchanged. We'll refund it." };
  return { ok: true };
}

export async function markFailed(orderId: string, reason: string) {
  // only the owner of the order may mark it
  const p = await db.payment.findUnique({ where: { razorpayOrderId: orderId } });
  if (p && (await ownedBusiness(p.businessId))) await failPayment({ id: p.id }, reason);
}

// PAY-15
export async function enableAutoRenew(businessId: number) {
  const o = await ownedBusiness(businessId);
  if (!o) return { error: "Not allowed." };
  if (!razorpayReady()) return { error: "Online payments aren't set up yet." };
  try { const r = await startAutoRenew(businessId); return "error" in r ? { error: r.error } : { ...r, mobile: o.user.mobile }; } catch (e) { return { error: (e as Error).message }; }
}
export async function confirmAutoRenew(subscriptionId: string, paymentId: string, signature: string) {
  // checkout signs "paymentId|subscriptionId" (the reverse of an order)
  if (!verifyCheckout(paymentId, subscriptionId, signature)) return { error: "Could not verify the authorisation." };
  await db.business.updateMany({ where: { autoRenewSubId: subscriptionId, autoRenewStatus: "created" }, data: { autoRenewStatus: "authenticated" } });
  return { ok: true };
}
export async function disableAutoRenew(businessId: number) {
  if (!(await ownedBusiness(businessId))) return { error: "Not allowed." };
  try { await stopAutoRenew(businessId); return { ok: true }; } catch (e) { return { error: (e as Error).message }; }
}

// PAY-16: a new business enters another business's referral code before its first plan
export async function enterReferral(f: FormData) {
  const id = Number(f.get("id")), o = await ownedBusiness(id);
  if (!o) return;
  const r = await applyReferralCode(id, String(f.get("code") ?? ""));
  redirect(`/dashboard/${id}/billing?msg=${encodeURIComponent(r.error ?? "Referral code applied. The business that referred you is rewarded once your first plan is paid.")}`);
}
