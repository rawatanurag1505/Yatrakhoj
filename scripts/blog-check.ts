import assert from "node:assert/strict";
import { PAGE_KIND, blocks, counterpart, cleanFaqs, indexFor, inline, parseBody, plain, readMinutes, restoreRevision, safeHref, parseFaqs, savePost, schemaExtraBlocks, schemaExtraProblem, slugify, startHindi } from "../lib/blog";
import { parseLinks } from "../lib/authors";
import { db } from "../lib/db";
import { docToText, textToDoc } from "../lib/richtext";

const T = "blogcheck-"; // slug prefix for everything this check creates
const input = (o: Partial<Parameters<typeof savePost>[1]> = {}) => ({ title: "Reaching Tungnath", slug: T + "tungnath", excerpt: "How to get there", body: "First.\n\n## Roads\n\nSecond.", destinationId: null, status: "published" as const, publishedAt: new Date(Date.now() - 1000), ...o });

async function main() {
  try {
    // body format: paragraphs, ## headings, nothing else is interpreted
    assert.deepEqual(blocks("A\r\n\r\n\r\n## H\n\nB <b>x</b>"), [{ h: false, text: "A" }, { h: true, text: "H" }, { h: false, text: "B <b>x</b>" }]);
    // rich text: lists, table, note, FAQ, bold and links
    const n = parseBody("Intro **bold** [a](/chopta)\n\n## H\n\n- one\n- two\n\n1. first\n2) second\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n> careful\n\n### Why?\n\nBecause.\n\n### Is it?\n\nYes.");
    assert.deepEqual(n.map((x) => x.t), ["p", "h", "ul", "ol", "table", "quote", "h", "p", "h", "p"]);
    assert.deepEqual(n[4], { t: "table", head: ["A", "B"], rows: [["1", "2"]] });
    assert.deepEqual(parseFaqs('[{"q":" Why? ","a":"Because."},{"q":"","a":"x"},{"q":1},7]'), [{ q: "Why?", a: "Because." }]);
    assert.deepEqual(parseFaqs("not json"), []); assert.equal(cleanFaqs("[]"), "");
    assert.equal(schemaExtraProblem(""), null); assert.equal(schemaExtraProblem('{"@type":"HowTo"}'), null);
    assert.ok(schemaExtraProblem("{oops")); assert.ok(schemaExtraProblem('{"name":"no type"}')); assert.ok(schemaExtraProblem("[1]"));
    assert.equal(schemaExtraBlocks('[{"@type":"A"},{"@type":"B"}]').length, 2); assert.deepEqual(schemaExtraBlocks("{oops"), []);
    assert.deepEqual(inline("x **b** [l](/p) y"), [{ text: "x " }, { text: "b", bold: true }, { text: " " }, { text: "l", href: "/p" }, { text: " y" }]);
    assert.equal(safeHref("javascript:alert(1)"), null); assert.equal(safeHref("//evil.com"), null); assert.equal(safeHref("https://a.b/c"), "https://a.b/c");
    // pictures: only our own /media files; the editor round-trips them, another site's picture is dropped
    const im = "Intro\n\n![Temple at dawn](/media/ab12-cd.webp)\n\nEnd";
    assert.deepEqual(parseBody(im)[1], { t: "img", alt: "Temple at dawn", src: "/media/ab12-cd.webp", caption: "" });
    assert.equal(docToText(textToDoc(im)), im);
    const cap = "![Temple](/media/ab12-cd.webp \"Dawn at Kedarnath, May 2026\")";
    assert.deepEqual(parseBody(cap)[0], { t: "img", alt: "Temple", src: "/media/ab12-cd.webp", caption: "Dawn at Kedarnath, May 2026" });
    assert.equal(docToText(textToDoc(cap)), cap);
    assert.equal(parseBody("![x](https://evil.com/a.webp)")[0].t, "p");
    assert.equal(docToText({ type: "doc", content: [{ type: "image", attrs: { src: "https://evil.com/a.png", alt: "x" } }, { type: "paragraph", content: [{ type: "text", text: "ok" }] }] }), "ok");
    // styles: italic, underline, strike, size/font/colour spans, alignment, divider; invalid style values are dropped
    assert.deepEqual(inline("a _b_ ++c++ ~~d~~"), [{ text: "a " }, { text: "b", italic: true }, { text: " " }, { text: "c", underline: true }, { text: " " }, { text: "d", strike: true }]);
    assert.deepEqual(inline("snake_case_word and 2 _ 3 _ 4").map((x) => x.italic), [undefined]);
    assert.deepEqual(inline("{size=lg|color=#B45309|bg=red|font=comic}x{/}"), [{ text: "x", size: "lg", color: "#b45309" }]);
    assert.deepEqual(inline("**_[go](/x)_**"), [{ text: "go", href: "/x", bold: true, italic: true }]);
    const st = "{center}## Title\n\n{right}Para with **_both_** and {size=xl|font=serif|color=#b45309|bg=#fef08a}big{/} and ++u++ ~~s~~\n\n---\n\nPlain";
    const sn = parseBody(st);
    assert.deepEqual(parseBody("# One\n\n#### Four\n\n###### Six\n\n####### seven hashes").map((x) => (x.t === "h" ? x.level : x.t)), [1, 4, 6, "p"]);
    assert.equal(docToText(textToDoc("# One\n\n##### Five")), "# One\n\n##### Five");
    assert.deepEqual(sn.map((x) => x.t), ["h", "p", "hr", "p"]); assert.equal((sn[0] as { align?: string }).align, "center"); assert.equal((sn[1] as { align?: string }).align, "right");
    assert.equal(docToText(textToDoc(st)), st);
    assert.equal(docToText({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "textStyle", attrs: { color: "rgb(0, 0, 0)", fontFamily: "Arial", fontSize: "14pt", backgroundColor: "rgb(255, 0, 0)" } }] }] }] }), "{bg=#ff0000}x{/}");
    assert.equal(docToText({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "beta", marks: [{ type: "italic" }, { type: "underline" }] }] }] }), "_++beta++_");
    assert.deepEqual(inline("_++beta++_"), [{ text: "beta", italic: true, underline: true }]);
    assert.deepEqual(inline("C++ and C++ rock"), [{ text: "C++ and C++ rock" }]);
    assert.equal(plain("**_x_** {size=lg}y{/}"), "x y");
    assert.equal(plain("[click](javascript:alert) **me**"), "click me");
    assert.equal(readMinutes("word ".repeat(450)), 2); assert.equal(readMinutes("short"), 1);
    // visual editor <-> text format
    const rt = "Intro **bold** [a](/chopta)\nsecond line\n\n## H\n\n- one\n- two\n\n1. first\n2. second\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n> careful\n\n### Why?\n\nBecause.";
    assert.equal(docToText(textToDoc(rt)), rt);
    const m = (text: string, ...marks: { type: string; attrs?: Record<string, unknown> }[]) => ({ type: "text", text, marks });
    assert.equal(docToText({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "go " }, m("here", { type: "bold" }, { type: "link", attrs: { href: "/x" } }), { type: "hardBreak" }, { type: "text", text: "next" }] }] }), "go **[here](/x)**\nnext");
    assert.equal(docToText({ type: "doc", content: [{ type: "paragraph", content: [m("bad", { type: "link", attrs: { href: "javascript:alert(1)" } })] }] }), "bad");
    assert.equal(docToText({ type: "doc", content: [{ type: "table", content: [{ type: "tableRow", content: [{ type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "a|b" }] }] }] }] }] }), "| a/b |\n|---|");
    assert.equal(docToText(textToDoc("")), "");
    assert.deepEqual(inline("**[go](/x)**"), [{ text: "go", href: "/x", bold: true }]);
    // author links: only the known networks, https only
    assert.deepEqual(parseLinks('{"instagram":"https://instagram.com/a","x":"http://x.com/a","youtube":"javascript:alert(1)","evil":"https://e.com","website":" https://a.in "}'), { instagram: "https://instagram.com/a", website: "https://a.in/" });
    assert.deepEqual(parseLinks("nope"), {});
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
    // content types are free text: a new name is kept, a differently-cased one joins the existing type
    const k1 = (await savePost(null, input({ slug: T + "kind1", kind: "  Pilgrim   Stories " }), admin))!;
    const k2 = (await savePost(null, input({ slug: T + "kind2", kind: "pilgrim stories" }), admin))!;
    assert.equal(k1.kind, "Pilgrim Stories"); assert.equal(k2.kind, "Pilgrim Stories");
    assert.equal((await savePost(null, input({ slug: T + "kind3", kind: "static PAGE" }), admin))!.kind, PAGE_KIND);
    assert.equal((await savePost(null, input({ slug: T + "kind4" }), admin))!.kind, "Travel guide");
    console.log("blog-check: all passed");
  } finally {
    await db.post.deleteMany({ where: { slug: { startsWith: T }, lang: "hi" } });
    await db.post.deleteMany({ where: { slug: { startsWith: T } } });
  }
}
main().finally(() => db.$disconnect());
