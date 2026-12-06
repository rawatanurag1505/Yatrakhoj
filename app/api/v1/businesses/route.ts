import { apiError, businessDto, businessInclude, json, pageOf } from "@/lib/api";
import { db } from "@/lib/db";

// Approved listings only. Filters: destination, category (slugs), q (name, English or Hindi).
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams, { page, limit, skip } = pageOf(sp);
  const q = (sp.get("q") ?? "").trim().slice(0, 80), destination = sp.get("destination"), category = sp.get("category");
  const where = {
    status: "approved",
    ...(destination && { destination: { slug: destination } }), ...(category && { category: { slug: category } }),
    ...(q && { OR: [{ name: { contains: q } }, { nameHi: { contains: q } }] }),
  };
  try {
    const [total, rows] = await Promise.all([
      db.business.count({ where }),
      db.business.findMany({ where, include: businessInclude, orderBy: [{ rating: "desc" }, { id: "asc" }], skip, take: limit }),
    ]);
    return json({ data: rows.map(businessDto), page, limit, total });
  } catch { return apiError("Bad request", 400); }
}
