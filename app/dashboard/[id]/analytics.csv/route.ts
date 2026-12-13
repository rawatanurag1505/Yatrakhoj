import { customRange, PERIODS, range, type Period } from "@/lib/analytics";
import { db } from "@/lib/db";
import { currentUser, ownBusinesses } from "@/lib/session";

// ANL-07: daily counts per event type for the chosen period. Premium (or admin) only, like the rest of advanced analytics.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser(), id = Number((await params).id);
  const b = user && (await db.business.findFirst({ where: { id, ...ownBusinesses(user, "any") } }));
  if (!b || !(b.plan === "premium" || user!.isAdmin)) return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams, p = q.get("p") as Period;
  const r = customRange(q.get("from") ?? "", q.get("to") ?? "") ?? range(PERIODS[p] ?? 30);
  const rows = await db.event.groupBy({ by: ["day", "type"], where: { businessId: id, day: { gte: r.from, lte: r.to } }, _count: true, orderBy: [{ day: "asc" }, { type: "asc" }] });
  const csv = ["day,event,count", ...rows.map((x) => `${x.day},${x.type},${x._count}`)].join("\n");
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="yatrakhoj-${b.slug}-${r.from}-to-${r.to}.csv"` } });
}
