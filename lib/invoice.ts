import { rupees } from "./payments";
import { A4, pdf, type Op } from "./pdf";

export type InvoiceData = {
  seller: { name: string; gstin: string; address: string; stateCode: string };
  buyer: { name: string; owner: string; address: string; gstin: string | null; stateCode: string };
  line: { description: string; sac: string; taxable: number };
  discount?: { code: string; paise: number };
  cgst: number; sgst: number; igst: number; tax: number; total: number; method: string; reference: string | null;
};

// ponytail: the built-in PDF font is Latin-1, so a Hindi business name prints as "?"; the web invoice shows it correctly.
export function invoicePdf(inv: { number: string; issuedAt: Date; data: string }, refundedPaise: number) {
  const d = JSON.parse(inv.data) as InvoiceData, ops: Op[] = [];
  let y = A4.h - 60;
  const line = (s: string, o: { x?: number; bold?: boolean; size?: number; keep?: boolean } = {}) => { ops.push({ t: "text", x: o.x ?? 50, y, s: s.slice(0, 90), bold: o.bold, size: o.size }); if (!o.keep) y -= (o.size ?? 10) + 7; };
  const amount = (label: string, paise: number, bold = false) => { line(label, { bold, keep: true }); line(rupees(paise), { x: 450, bold }); };
  line("Tax invoice", { size: 20, bold: true });
  line(`No. ${inv.number}   Date ${inv.issuedAt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}`);
  y -= 10;
  line("From", { bold: true });
  for (const s of [d.seller.name, d.seller.address, `GSTIN ${d.seller.gstin || "not set"}   State code ${d.seller.stateCode}`]) line(s);
  y -= 10;
  line("Billed to", { bold: true });
  for (const s of [d.buyer.name, d.buyer.owner, d.buyer.address, `${d.buyer.gstin ? `GSTIN ${d.buyer.gstin}` : "Unregistered"}   State code ${d.buyer.stateCode}`]) line(s);
  y -= 10;
  amount(`${d.line.description} (SAC ${d.line.sac})`, d.line.taxable + (d.discount?.paise ?? 0));
  if (d.discount) { amount(d.discount.code === "REFERRAL" ? "Referral credit" : `Discount, code ${d.discount.code}`, -d.discount.paise); amount("Taxable value", d.line.taxable); }
  if (d.igst) amount("IGST 18%", d.igst);
  else { amount("CGST 9%", d.cgst); amount("SGST 9%", d.sgst); }
  amount("Total", d.total, true);
  y -= 10;
  line(`Paid by ${d.method}${d.reference ? `, ref ${d.reference}` : ""}${refundedPaise ? `, ${rupees(refundedPaise)} refunded` : ""}`);
  line("This is a computer-generated invoice.", { size: 8 });
  return pdf(ops);
}
