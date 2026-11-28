// PAY-14: coupon codes (percentage or flat), with usage limits, validity dates and an optional plan list.
// The discount comes off the plan price before GST, so tax and the invoice follow the discounted amount.
// ponytail: a business can use a code once; usage is checked when the payment is created, so two payments created in the
// same instant can overshoot maxUses by one. Add a row lock (Postgres) if limits become money-critical.
import { db } from "./db";

export const MIN_CHARGE = 100; // paise: a coupon never takes the price below ₹1 (Razorpay can't charge ₹0)
const HOUR = 3600_000;

export const normalize = (c: string) => c.trim().toUpperCase().replace(/\s+/g, "");
export const describe = (c: { kind: string; value: number }) => (c.kind === "percent" ? `${c.value}% off` : `₹${(c.value / 100).toLocaleString("en-IN")} off`);

export type Applied = { couponId: number; code: string; discountPaise: number };

// A used-up code counts paid and awaiting-approval payments (refunded ones stay used) and unfinished checkouts from the last hour
const holds = (hourAgo: Date) => ({ OR: [{ status: { in: ["paid", "pending_approval", "partially_refunded", "refunded"] } }, { status: "created", createdAt: { gt: hourAgo } }] });

export async function applyCoupon(code: string, o: { businessId: number; planKey: string; amountPaise: number }, now = new Date()): Promise<Applied | { error: string }> {
  const c = await db.coupon.findUnique({ where: { code: normalize(code) } });
  // one message for unknown, switched-off and out-of-date codes, so codes can't be probed
  if (!c || !c.enabled || (c.startsAt && c.startsAt > now) || (c.endsAt && c.endsAt < now)) return { error: "That code isn't valid." };
  if (c.plans && !c.plans.split(",").includes(o.planKey)) return { error: "That code doesn't apply to this plan." };
  const hold = holds(new Date(now.getTime() - HOUR));
  if (c.maxUses != null && (await db.payment.count({ where: { couponId: c.id, ...hold } })) >= c.maxUses) return { error: "That code has been fully used." };
  if (await db.payment.count({ where: { couponId: c.id, businessId: o.businessId, ...hold } })) return { error: "You have already used that code." };
  const raw = c.kind === "percent" ? Math.floor((o.amountPaise * c.value) / 100) : c.value;
  const discountPaise = Math.min(raw, o.amountPaise - MIN_CHARGE);
  if (discountPaise <= 0) return { error: "That code doesn't apply to this amount." };
  return { couponId: c.id, code: c.code, discountPaise };
}
