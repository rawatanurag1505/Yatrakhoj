import { db } from "@/lib/db";
import { handleSubscriptionEvent } from "@/lib/autorenew";
import { activate, failPayment, handleRefundEvent, verifyWebhook } from "@/lib/payments";

// PAY-03: signature-verified, idempotent. Razorpay retries on non-2xx, so anything we've already handled returns 200.
export async function POST(req: Request) {
  const raw = await req.text(); // the signature covers the exact bytes, so verify before parsing
  if (!verifyWebhook(raw, req.headers.get("x-razorpay-signature"))) return new Response("bad signature", { status: 400 });

  const ev = JSON.parse(raw) as { event: string; payload?: { subscription?: { entity?: { id: string } }; payment?: { entity?: { id: string; order_id: string; error_description?: string; amount_refunded?: number } } } };
  if (ev.event.startsWith("subscription.")) return Response.json(await handleSubscriptionEvent(ev as never)); // PAY-15
  const pay = ev.payload?.payment?.entity;
  if (ev.event.startsWith("refund.")) return Response.json(await handleRefundEvent(ev.event, pay));
  if (!pay?.order_id) return Response.json({ ignored: ev.event });
  const p = await db.payment.findUnique({ where: { razorpayOrderId: pay.order_id } });
  if (!p) return Response.json({ ignored: "unknown order" });

  if (ev.event === "payment.captured" || ev.event === "order.paid") await activate(p.id, { razorpayPaymentId: pay.id });
  // PAY-10: keep the reason; a later successful retry on the same order still activates (failed -> paid is allowed)
  if (ev.event === "payment.failed") await failPayment({ id: p.id }, pay.error_description ?? "");
  return Response.json({ ok: true });
}
