import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { rupees } from "@/lib/payments";
import { ownBusinesses, requireUser } from "@/lib/session";
import PrintButton from "./PrintButton";
export const dynamic = "force-dynamic";
export const metadata = { title: "Invoice", robots: { index: false, follow: false } };

type Data = {
  seller: { name: string; gstin: string; address: string; stateCode: string };
  buyer: { name: string; owner: string; address: string; gstin: string | null; stateCode: string };
  line: { description: string; sac: string; taxable: number };
  discount?: { code: string; paise: number };
  cgst: number; sgst: number; igst: number; tax: number; total: number; method: string; reference: string | null;
};

// PAY-08: the web invoice; lib/invoice.ts makes the downloadable PDF
export default async function Invoice({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  const user = await requireUser(`/invoice/${number}`);
  const inv = await db.invoice.findFirst({ where: { number, payment: { business: ownBusinesses(user) } }, include: { payment: true } });
  if (!inv) notFound();
  const d = JSON.parse(inv.data) as Data, row = "flex justify-between border-b py-1";
  return (
    <main className="mx-auto max-w-2xl space-y-6 p-8 text-sm">
      <div className="flex items-start justify-between">
        <div><h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.03em]">Tax invoice</h1><p>No. <b>{inv.number}</b> · {inv.issuedAt.toLocaleDateString("en-IN")}</p></div>
        <div className="flex gap-2 print:hidden"><a href={`/invoice/${inv.number}/pdf`} className="btn-ghost h-10">Download PDF</a><PrintButton /></div>
      </div>
      <div className="grid grid-cols-2 gap-6">
        <div><p className="text-gray-500">From</p><p className="font-semibold">{d.seller.name}</p><p>{d.seller.address}</p>
          <p>GSTIN {d.seller.gstin || "not set"} · State code {d.seller.stateCode}</p></div>
        <div><p className="text-gray-500">Billed to</p><p className="font-semibold">{d.buyer.name}</p><p>{d.buyer.owner}</p><p>{d.buyer.address}</p>
          <p>{d.buyer.gstin ? `GSTIN ${d.buyer.gstin}` : "Unregistered"} · State code {d.buyer.stateCode}</p></div>
      </div>
      <div>
        {d.discount ? <>
          <div className={`${row} font-semibold`}><span>{d.line.description} (SAC {d.line.sac})</span><span>{rupees(d.line.taxable + d.discount.paise)}</span></div>
          <div className={row}><span>{d.discount.code === "REFERRAL" ? "Referral credit" : `Discount, code ${d.discount.code}`}</span><span>-{rupees(d.discount.paise)}</span></div>
          <div className={row}><span>Taxable value</span><span>{rupees(d.line.taxable)}</span></div></>
          : <div className={`${row} font-semibold`}><span>{d.line.description} (SAC {d.line.sac})</span><span>{rupees(d.line.taxable)}</span></div>}
        {d.igst ? <div className={row}><span>IGST 18%</span><span>{rupees(d.igst)}</span></div> : <>
          <div className={row}><span>CGST 9%</span><span>{rupees(d.cgst)}</span></div>
          <div className={row}><span>SGST 9%</span><span>{rupees(d.sgst)}</span></div></>}
        <div className={`${row} text-base font-bold`}><span>Total</span><span>{rupees(d.total)}</span></div>
      </div>
      <p>Paid by {d.method}{d.reference && ` · ref ${d.reference}`}{inv.payment.refundedPaise > 0 && ` · ${rupees(inv.payment.refundedPaise)} refunded`}</p>
      <p className="text-xs text-gray-500">This is a computer-generated invoice.</p>
    </main>
  );
}
