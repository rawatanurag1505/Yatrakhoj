"use server";
import { db } from "@/lib/db";
import { activate, createPayment, razorpayKeyId, razorpayReady, rzp, verifyCheckout } from "@/lib/payments";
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
  await activate(p.id, { razorpayPaymentId: paymentId });
  return { ok: true };
}

export async function markFailed(orderId: string, reason: string) {
  await db.payment.updateMany({ where: { razorpayOrderId: orderId, status: "created" }, data: { status: "failed", failureReason: reason.slice(0, 200) || "Payment failed" } });
}
