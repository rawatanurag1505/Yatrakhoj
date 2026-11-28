import assert from "node:assert/strict";
import { blocks, counterpart, indexFor, restoreRevision, savePost, slugify, startHindi } from "../lib/blog";
import { db } from "../lib/db";

const T = "blogcheck-"; // slug prefix for everything this check creates
const input = (o: Partial<Parameters<typeof savePost>[1]> = {}) => ({ title: "Reaching Tungnath", slug: T + "tungnath", excerpt: "How to get there", body: "First.\n\n## Roads\n\nSecond.", destinationId: null, status: "published" as const, publishedAt: new Date(Date.now() - 1000), ...o });

async function main() {
  try {
    // body format: paragraphs, ## headings, nothing else is interpreted
    assert.deepEqual(blocks("A\r\n\r\n\r\n## H\n\nB <b>x</b>"), [{ h: false, text: "A" }, { h: true, text: "H" }, { h: false, text: "B <b>x</b>" }]);
    assert.equal(slugify("How to reach Tungnath!"), "how-to-reach-tungnath");
    assert.equal(slugify("तुंगनाथ"), ""); // Devanagari alone gives no slug, so savePost refuses it

    const admin = (await db.user.findFirstOrThrow({ where: { isAdmin: true } })).id;
    assert.equal(await savePost(null, input({ slug: "तुंगनाथ" }), admin), null);
    assert.equal(await savePost(null, input({ body: "  " }), admin), null);
    const en = (await savePost(null, input(), admin))!;
    assert.equal(en.lang, "en");
    assert.equal(await savePost(null, input(), admin), null); // slug taken

    // CMS-07: Hindi version is linked, starts as a hidden draft, and only one per original
    const hi = (await startHindi(en.id, admin))!;
    assert.equal(hi.lang, "hi");
    assert.equal(hi.translationOfId, en.id);
    assert.equal(hi.status, "draft");
    assert.equal(await startHindi(en.id, admin), null);
    assert.equal(await startHindi(hi.id, admin), null); // not from a Hindi post

    // a draft Hindi version is invisible: Hindi readers still get English, and there is no counterpart link
    assert.equal((await counterpart(en)), null);
    const idx = async (l: "en" | "hi") => (await indexFor(l)).filter((p) => p.slug.startsWith(T));
    assert.deepEqual((await idx("hi")).map((p) => p.lang), ["en"]);

    // publish the Hindi text: Hindi readers get it, English readers still get English, the pair links both ways
    await savePost(hi.id, { ...input({ slug: hi.slug, title: "तुंगनाथ कैसे पहुँचें", body: "पहला।" }) }, admin);
    assert.deepEqual((await idx("hi")).map((p) => p.slug), [hi.slug]);
    assert.deepEqual((await idx("en")).map((p) => p.slug), [en.slug]);
    assert.equal((await counterpart(en))?.id, hi.id);
    assert.equal((await counterpart(hi))?.id, en.id);

    // scheduling: a future publish date is not shown yet
    const later = (await savePost(null, input({ slug: T + "later", publishedAt: new Date(Date.now() + 86400_000) }), admin))!;
    assert.ok(!(await idx("en")).some((p) => p.id === later.id));
    assert.ok((await indexFor("en", new Date(Date.now() + 2 * 86400_000))).some((p) => p.id === later.id));

    // CMS-06: edits keep the old text; restoring brings it back and is itself undoable
    assert.equal(await db.postRevision.count({ where: { postId: en.id } }), 0);
    await savePost(en.id, input({ body: "Changed." }), admin);
    await savePost(en.id, input({ body: "Changed." }), admin); // no text change, no revision
    const revs = await db.postRevision.findMany({ where: { postId: en.id } });
    assert.equal(revs.length, 1);
    assert.match(revs[0].body, /^First\./);
    await restoreRevision(revs[0].id, admin);
    assert.match((await db.post.findUniqueOrThrow({ where: { id: en.id } })).body, /^First\./);
    assert.equal(await db.postRevision.count({ where: { postId: en.id } }), 2);
    console.log("blog-check: all passed");
  } finally {
    await db.post.deleteMany({ where: { slug: { startsWith: T }, lang: "hi" } });
    await db.post.deleteMany({ where: { slug: { startsWith: T } } });
  }
}
main().finally(() => db.$disconnect());
