import { db } from "@/lib/db";
import { popularSearches } from "@/lib/search";

// SRCH-02: grouped suggestions from two characters; with nothing typed, the popular searches. Public, read-only, names only.
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return Response.json({ popular: await popularSearches() });
  const has = { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { nameHi: { contains: q, mode: "insensitive" as const } }] };
  const [destinations, businesses, categories] = await Promise.all([
    db.destination.findMany({ where: { ...has, published: true }, select: { name: true, slug: true }, take: 4 }),
    db.business.findMany({ where: { status: "approved", ...has }, select: { name: true, slug: true, destination: { select: { name: true } } }, orderBy: { rating: "desc" }, take: 5 }),
    db.category.findMany({ where: { ...has, active: true }, select: { name: true }, take: 4 }),
  ]);
  return Response.json({
    destinations: destinations.map((d) => ({ label: d.name, href: `/${d.slug}` })),
    businesses: businesses.map((b) => ({ label: b.name, note: b.destination.name, href: `/business/${b.slug}` })),
    categories: categories.map((c) => ({ label: c.name, href: `/search?q=${encodeURIComponent(c.name)}` })),
  });
}
