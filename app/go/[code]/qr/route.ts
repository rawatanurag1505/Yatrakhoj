import QRCode from "qrcode";
import { db } from "@/lib/db";

// TRK-06: printable QR for a campaign link (SVG scales for hoardings)
export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const c = await db.campaign.findUnique({ where: { code: (await params).code } });
  if (!c) return new Response("Not found", { status: 404 });
  const svg = await QRCode.toString(new URL(`/go/${c.code}`, process.env.SITE_URL ?? "http://localhost:3000").href, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml", "Content-Disposition": `inline; filename="yatrakhoj-${c.code}.svg"` } });
}
