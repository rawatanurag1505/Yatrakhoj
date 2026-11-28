import { PERIODS, type Period } from "@/lib/analytics";
import { db } from "@/lib/db";
import { analyticsPdf } from "@/lib/report";
import { currentUser, ownBusinesses } from "@/lib/session";

// ANL-07: printable report for the chosen period. Same access rule as the CSV: Premium (or admin) only.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser(), id = Number((await params).id);
  const b = user && (await db.business.findFirst({ where: { id, ...ownBusinesses(user, "any") }, include: { destination: true } }));
  if (!b || !(b.plan === "premium" || user!.isAdmin)) return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams.get("p") as Period, p: Period = q in PERIODS ? q : "30d";
  const pdf = await analyticsPdf(b, p);
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="yatrakhoj-${b.slug}-${p}.pdf"` } });
}
