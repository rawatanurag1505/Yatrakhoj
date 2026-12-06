import { body, mine, own, ownError } from "@/lib/api";
import { replyToReview } from "@/lib/reviews";

// { reply: "..." } answers a review of your business (1,000 characters, replaces any earlier reply; empty removes it).
// Owner, admin, or staff with the reviews permission. Review ids come from GET /api/v1/businesses/{slug}/reviews.
export const PUT = (req: Request, { params }: { params: Promise<{ id: string }> }) => mine(async (u) => {
  const b = await body(req);
  if (!b || typeof b.reply !== "string") return ownError("Send {\"reply\": \"...\"}.", 400);
  return (await replyToReview(u, Number((await params).id), b.reply)) ? own({ ok: true }) : ownError("Review not found.", 404);
});
