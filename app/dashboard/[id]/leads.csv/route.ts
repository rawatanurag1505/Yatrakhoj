import { db } from "@/lib/db";
import { istDay } from "@/lib/ist";
import { csvCell, leadWhere } from "@/lib/leads";
import { currentUser, ownBusinesses } from "@/lib/session";

// ENQ-07: traveller contact details, so it needs the "enquiries" permission
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser(), id = Number((await params).id);
  const b = user && (await db.business.findFirst({ where: { id, ...ownBusinesses(user, "enquiries") } }));
  if (!b) return new Response("Not found", { status: 404 });
  const list = await db.enquiry.findMany({ where: leadWhere(id, Object.fromEntries(new URL(req.url).searchParams)), orderBy: { createdAt: "desc" } });
  const head = ["reference", "date", "name", "mobile", "status", "source", "device", "details", "note"];
  const rows = list.map((e) => [e.ref, istDay(e.createdAt), e.name, e.mobile, e.status, e.source, e.device, e.details, e.note]);
  return new Response("\uFEFF" + [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="yatrakhoj-leads-${b.slug}.csv"` },
  });
}
