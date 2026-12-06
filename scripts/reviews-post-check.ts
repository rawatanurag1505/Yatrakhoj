// Self-check for postReview, the one function behind the website form and POST /api/v1/businesses/<slug>/reviews.
// Throwaway user, removed at the end. Run: npx tsx --env-file=.env scripts/reviews-post-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { postReview } from "../lib/reviews";

const TAG = Date.now().toString().slice(-8);
const base = { get: () => undefined, files: [], ip: "1.2.3.4", ua: "check" };
const long = "A really lovely stay with a view of the mountains, would go back again soon.";

async function main() {
  const u = await db.user.create({ data: { mobile: `72${TAG}` } });
  const b = await db.business.findFirstOrThrow({ where: { status: "approved", reviews: { none: {} }, ownerId: { not: u.id } } });
  const was = { rating: b.rating, reviewCount: b.reviewCount };
  const post = (o: Partial<Parameters<typeof postReview>[1]>) => postReview(u, { slug: b.slug, rating: 5, text: long, ...base, ...o });
  try {
    assert.match(((await post({ rating: 0 })) as { error: string }).error, /star/);
    assert.match(((await post({ rating: 3.5 })) as { error: string }).error, /star/);
    assert.match(((await post({ text: "too short" })) as { error: string }).error, /20 to 1,500/);
    assert.match(((await post({ slug: "nope-nope" })) as { error: string }).error, /not found/);
    assert.match(((await post({ files: Array(6).fill(new File(["x"], "a.jpg")) })) as { error: string }).error, /Up to 5/);
    assert.equal(await db.review.count({ where: { userId: u.id } }), 0, "rejections save nothing");

    const r = await post({});
    assert.ok("published" in r && r.published, "a clean review goes live");
    const row = await db.review.findFirstOrThrow({ where: { userId: u.id } });
    assert.equal(row.status, "published");
    assert.ok(row.ipHash && row.uaHash && !row.ipHash.includes("1.2.3.4"));
    assert.equal((await db.business.findUniqueOrThrow({ where: { id: b.id } })).reviewCount, 1);

    // posting again edits the same row; a link sends it to a moderator and out of the average
    const e = await post({ rating: 2, text: `${long} see https://example.com` });
    assert.ok("published" in e && !e.published);
    assert.equal(await db.review.count({ where: { userId: u.id } }), 1);
    assert.equal((await db.business.findUniqueOrThrow({ where: { id: b.id } })).reviewCount, 0);

    // 30 days after the first post, editing is closed
    await db.review.update({ where: { id: row.id }, data: { createdAt: new Date(Date.now() - 31 * 86400_000) } });
    assert.match(((await post({})) as { error: string }).error, /30 days/);

    // an owner can't review their own listing
    await db.business.update({ where: { id: b.id }, data: { ownerId: u.id } });
    assert.match(((await post({})) as { error: string }).error, /own business/);
  } finally {
    await db.review.deleteMany({ where: { userId: u.id } });
    await db.business.update({ where: { id: b.id }, data: { ownerId: b.ownerId, ...was } });
    await db.user.delete({ where: { id: u.id } });
    await db.$disconnect();
  }
  console.log("reviews-post-check ok");
}
main();
