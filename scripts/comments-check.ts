// Self-check for blog comments, the reCAPTCHA check and review removal. Everything made here is removed at the end.
// Run: npx tsx --env-file=.env scripts/comments-check.ts   (test database only: it writes and deletes rows)
import assert from "node:assert/strict";
import { digest } from "../lib/auth";
import { PAGE_KIND } from "../lib/blog";
import { captchaKey, checkCaptcha } from "../lib/captcha";
import { postComment } from "../lib/comments";
import { db } from "../lib/db";
import { recomputeRating, removeReview } from "../lib/reviews";

const TAG = Date.now().toString().slice(-8), IP = `zz-${TAG}`, NAME = `zz${TAG.slice(-6)}`;
const form = (o: Record<string, string> = {}) => { const fd = new FormData(); for (const [k, v] of Object.entries({ name: NAME, text: "Lovely guide, thank you.", ...o })) fd.set(k, v); return fd; };
const keys = (on: boolean) => { process.env.RECAPTCHA_SITE_KEY = on ? "site" : ""; process.env.RECAPTCHA_SECRET_KEY = on ? "secret" : ""; };

async function main() {
  const real = globalThis.fetch;
  // Google's answer is played here: the token reads "action:score", anything else is rejected
  const google = (async (_: unknown, init?: RequestInit) => {
    const [action, score] = (init!.body as URLSearchParams).get("response")!.split(":");
    return Response.json(score === undefined ? { success: false } : { success: true, action, ...(score && { score: Number(score) }) });
  }) as typeof fetch;
  const ask = (token: string) => checkCaptcha(form({ "g-recaptcha-response": token }), "comment");
  const u = await db.user.create({ data: { mobile: `73${TAG}` } });
  const post = (slug: string, o: object = {}) => db.post.create({ data: { slug, title: slug, body: "text", authorId: u.id, status: "published", publishedAt: new Date(Date.now() - 1000), ...o } });
  const [a, page, draft] = await Promise.all([post(`zz-a-${TAG}`), post(`zz-page-${TAG}`, { kind: PAGE_KIND }), post(`zz-draft-${TAG}`, { status: "draft" })]);
  try {
    keys(false);
    assert.equal(captchaKey(), "", "off without keys");
    assert.equal(await checkCaptcha(form(), "comment"), "ok");
    assert.equal(await postComment(a.slug, form({ name: "" }), IP), "invalid");
    assert.equal(await postComment(page.slug, form(), IP), "gone", "static pages take no comments");
    assert.equal(await postComment(draft.slug, form(), IP), "gone");
    assert.equal(await postComment(a.slug, form({ website: "x" }), IP), "waiting");
    assert.equal(await db.comment.count({ where: { postId: a.id } }), 0, "refusals and bots save nothing");
    assert.equal(await postComment(a.slug, form(), IP), "waiting", "without reCAPTCHA every comment waits");

    keys(true);
    globalThis.fetch = google;
    assert.equal(await ask("comment:0.9"), "ok");
    assert.equal(await ask("comment:0.5"), "ok");
    assert.equal(await ask("comment:0.3"), "low");
    assert.equal(await ask("contact:0.9"), "fail", "an answer made for another form");
    assert.equal(await ask("comment:"), "fail", "no score: not v3 keys");
    assert.equal(await ask("junk"), "fail");
    const send = (token: string, text?: string) => postComment(a.slug, form({ "g-recaptcha-response": token, ...(text && { text }) }), IP);
    assert.equal(await postComment(a.slug, form(), IP), "captcha", "no answer");
    assert.equal(await send("junk"), "captcha");
    assert.equal(await send("comment:0.9"), "live");
    assert.equal(await send("comment:0.1"), "waiting", "a low score waits, it is not turned away");
    assert.equal(await send("comment:0.9", "cheap loans at spam.com"), "waiting", "links wait");
    assert.deepEqual([await db.comment.count({ where: { postId: a.id, status: "published" } }), await db.comment.count({ where: { postId: a.id, status: "pending" } })], [1, 3]);
    for (let i = 0; i < 6; i++) await send("comment:0.9");
    assert.equal(await send("comment:0.9"), "limit", "10 an hour from one address");
    globalThis.fetch = (async () => { throw new Error("offline"); }) as typeof fetch;
    assert.equal(await ask("comment:0.9"), "fail", "refused if Google can't be asked");
    globalThis.fetch = real;

    await db.post.delete({ where: { id: a.id } });
    assert.equal(await db.comment.count({ where: { postId: a.id } }), 0, "comments go with their article");

    const b = await db.business.findFirstOrThrow({ where: { status: "approved", reviews: { none: {} }, ownerId: { not: u.id } } });
    const r = await db.review.create({ data: { businessId: b.id, userId: u.id, rating: 4, text: "spam spam spam spam spam", status: "published" } });
    await recomputeRating(b.id);
    assert.equal((await db.business.findUniqueOrThrow({ where: { id: b.id } })).reviewCount, 1);
    assert.ok(await removeReview(r.id));
    assert.equal(await removeReview(r.id), null, "already gone");
    const after = await db.business.findUniqueOrThrow({ where: { id: b.id } });
    assert.deepEqual([after.reviewCount, after.rating], [0, 0]);
    console.log("comments: all passed");
  } finally {
    globalThis.fetch = real;
    await db.post.deleteMany({ where: { authorId: u.id } });
    await db.review.deleteMany({ where: { userId: u.id } });
    await db.inboxItem.deleteMany({ where: { text: { contains: NAME } } });
    await db.hit.deleteMany({ where: { key: `comment:${digest(IP)}` } });
    await db.user.delete({ where: { id: u.id } });
    await db.$disconnect();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
