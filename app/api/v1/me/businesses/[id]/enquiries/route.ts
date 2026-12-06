import { mine, own, ownError } from "@/lib/api";
import { db } from "@/lib/db";
import { ownBusinesses } from "@/lib/session";

// Leads for one business, newest first, for the owner or staff allowed to see enquiries. The traveller's own "did you book" answer is not included.
export const GET = (_: Request, { params }: { params: Promise<{ id: string }> }) => mine(async (u) => {
  const id = Number((await params).id);
  if (!(await db.business.count({ where: { id, ...ownBusinesses(u, "enquiries") } }))) return ownError("Not found.", 404);
  const list = await db.enquiry.findMany({ where: { businessId: id }, orderBy: { createdAt: "desc" }, take: 100 });
  return own({ data: list.map((e) => ({
    id: e.id, ref: e.ref, name: e.name, mobile: e.mobile, details: JSON.parse(e.details) as Record<string, string>, source: e.source,
    status: e.status, note: e.note, followUpAt: e.followUpAt, createdAt: e.createdAt,
  })) });
});
