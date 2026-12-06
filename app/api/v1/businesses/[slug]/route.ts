import { apiError, businessDto, businessInclude, json } from "@/lib/api";
import { db } from "@/lib/db";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const b = await db.business.findFirst({ where: { slug: (await params).slug, status: "approved" }, include: businessInclude });
  return b ? json({ data: businessDto(b) }) : apiError("Not found", 404);
}
