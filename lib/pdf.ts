// Minimal one-page A4 PDF writer: built-in Helvetica, text and filled rectangles. No dependency; enough for a printable report.
// ponytail: single page, Latin-1 only (other characters print as "?"), no wrapping. Switch to pdfkit if reports grow past one page or need Hindi.
export type Op = { t: "text"; x: number; y: number; s: string; size?: number; bold?: boolean; gray?: number } | { t: "rect"; x: number; y: number; w: number; h: number; gray?: number };
export const A4 = { w: 595, h: 842 };

const safe = (s: string) => s.replace(/₹/g, "Rs ").replace(/[^\x20-\x7e\xa0-\xff]/g, "?").replace(/[\\()]/g, (c) => "\\" + c);

export function pdf(ops: Op[]): Buffer {
  const g = (n = 0) => `${n} ${n} ${n}`;
  const content = ops.map((o) => o.t === "rect" ? `${g(o.gray)} rg ${o.x} ${o.y} ${o.w} ${o.h} re f` : `BT ${g(o.gray)} rg /${o.bold ? "F2" : "F1"} ${o.size ?? 10} Tf ${o.x} ${o.y} Td (${safe(o.s)}) Tj ET`).join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
  ];
  let out = "%PDF-1.4\n"; const at: number[] = [];
  objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1"); // everything is Latin-1, so string length = byte offset
}
