import { db } from "@/lib/db";
import { invoicePdf } from "@/lib/invoice";
import { currentUser, ownBusinesses } from "@/lib/session";

export async function GET(req: Request, { params }: { params: Promise<{ number: string }> }) {
  const { number } = await params, user = await currentUser();
  if (!user) return Response.redirect(new URL(`/login?next=${encodeURIComponent(`/invoice/${number}`)}`, req.url));
  const inv = await db.invoice.findFirst({ where: { number, payment: { business: ownBusinesses(user) } }, include: { payment: true } });
  if (!inv) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(invoicePdf(inv, inv.payment.refundedPaise)), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${inv.number}.pdf"` } });
}
