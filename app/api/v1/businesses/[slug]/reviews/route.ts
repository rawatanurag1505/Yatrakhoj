import { apiError, json, mine, own, ownError } from "@/lib/api";
import { db } from "@/lib/db";
import { photoUrl } from "@/lib/photos";
import { postReview } from "@/lib/reviews";

// Published reviews, newest first. Reviewer names show as the first word only; hashes and report counts stay private.
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const b = await db.business.findFirst({ where: { slug: (await params).slug, status: "approved" }, select: { id: true } });
  if (!b) return apiError("Not found", 404);
  const rs = await db.review.findMany({ where: { businessId: b.id, status: "published" }, orderBy: { createdAt: "desc" }, take: 50, include: { user: { select: { name: true } } } });
  return json({ data: rs.map((r) => ({
    id: r.id, rating: r.rating, text: r.text, aspects: JSON.parse(r.aspects) as Record<string, number>, verified: r.verified, reply: r.reply, createdAt: r.createdAt,
    reviewer: r.user.name?.split(" ")[0] ?? null, photos: r.photos ? r.photos.split(",").map((f) => ({ url: photoUrl(f), thumbnail: photoUrl(f, true) })) : [],
  })) });
}

// multipart/form-data, same fields as the website form: rating, text, aspect_Service..., and up to 5 files named photos.
// Posting again edits your review (for 30 days). `status` says whether it is live or waiting for a moderator.
export const POST = (req: Request, { params }: { params: Promise<{ slug: string }> }) => mine(async (u) => {
  const fd = await req.formData().catch(() => null);
  if (!fd) return ownError("Send multipart form data.", 400);
  const r = await postReview(u, {
    slug: (await params).slug, rating: Number(fd.get("rating")), text: String(fd.get("text") ?? "").trim(), get: (k) => fd.get(k),
    files: fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0),
    ip: req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "", ua: req.headers.get("user-agent") ?? "",
  });
  return "error" in r ? ownError(r.error, r.error === "Business not found." ? 404 : 400) : own({ message: r.message, status: r.published ? "published" : "pending" });
});
