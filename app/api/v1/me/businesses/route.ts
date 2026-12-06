import { mine, own } from "@/lib/api";
import { db } from "@/lib/db";

// The businesses this user owns or works for. role says which; staff see only what their permissions allow.
export const GET = () => mine(async (u) => {
  const list = await db.business.findMany({
    where: { OR: [{ ownerId: u.id }, { staff: { some: { userId: u.id } } }] }, orderBy: { name: "asc" },
    include: { category: true, destination: true, staff: { where: { userId: u.id } }, _count: { select: { enquiries: { where: { status: "new" } } } } },
  });
  return own({ data: list.map((b) => ({
    id: b.id, slug: b.slug, name: b.name, status: b.status, category: b.category.name, destination: b.destination.name,
    role: b.ownerId === u.id ? "owner" : "staff", permissions: b.ownerId === u.id ? ["enquiries", "photos", "reviews", "staff"] : b.staff[0]?.perms.split(",").filter(Boolean) ?? [],
    newEnquiries: b._count.enquiries,
  })) });
});
