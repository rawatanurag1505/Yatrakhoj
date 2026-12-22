// ADM-07 / NFR-COMP-02: pure self-check for static pages and homepage copy. No database queries, so it runs anywhere:
// npx tsx scripts/pages-check.ts
import assert from "node:assert/strict";
import { GRACE_DAYS, GST_RATE } from "../lib/payments";
import { REFERRAL_PCT } from "../lib/referrals";
import { GUIDES } from "../lib/help";
import type { RichText } from "../lib/page-text";
import {
  defaults, faqList, isPageSlug, lineList, mergeContent, PAGE_DEFS, PAGE_SLUGS, pageKey, pairList, parseStored,
  helpGuides, resolvePage, safePageHref, txt, validatePageInput, type PageContent, type PageInput,
} from "../lib/pages";

const structured = (slug: "home" | "about" | "contact" | "for-business", over: Partial<PageInput> = {}, content: Partial<PageContent> = {}): PageInput => ({
  published: true, seoTitle: "", metaDescription: "", ...over,
  content: { ...(defaults(slug, "en").content as PageContent), ...content },
});

function main() {
  // --- help guides: the built-in copy survives an unchanged save, in both languages -----------
  for (const [i, lang] of (["en", "hi"] as const).entries()) {
    const d = defaults("help", lang), saved = validatePageInput("help", { published: true, seoTitle: "", metaDescription: "", content: d.content });
    assert.ok(saved.ok, `${lang} help defaults pass validation`);
    const shown = helpGuides(mergeContent("help", d.content, (saved as { value: { content: PageContent } }).value.content) as PageContent);
    assert.deepEqual(shown, GUIDES.map((g) => ({ id: g.id, title: g.title[i], steps: g.steps.map((s) => s[i]) })));
  }
  const help = defaults("help", "en").content as PageContent, rows = pairList(help, "guides");
  const moved = helpGuides({ ...help, guides: [rows[1], { a: "New guide", b: "One\n\n Two " }] });
  assert.deepEqual(moved.map((g) => g.id), ["photos", "guide-2"], "a moved built-in guide keeps its anchor");
  assert.deepEqual(moved[1].steps, ["One", "Two"]);
  for (const guides of [[{ a: "No steps", b: "" }], []])
    assert.equal(validatePageInput("help", { published: true, seoTitle: "", metaDescription: "", content: { ...help, guides } }).ok, false, "half-filled or empty is refused");

  // --- page registry and built-in copy ------------------------------------------------------
  assert.deepEqual([...PAGE_SLUGS], ["home", "about", "contact", "for-business", "help", "review-guidelines", "privacy", "terms", "refund-policy", "sponsored-content-policy"]);
  assert.ok(isPageSlug("privacy") && !isPageSlug("bogus"));
  assert.equal(pageKey("privacy", "hi"), "page.privacy.hi");
  for (const slug of PAGE_SLUGS) {
    const def = PAGE_DEFS[slug], d = defaults(slug, "en");
    assert.ok(def.label && def.path.startsWith("/"), `${slug} has a label and path`);
    assert.ok(d.metaDescription.length > 20, `${slug} has a meta description`);
    if (def.kind === "rich") {
      const r = d.content as RichText;
      assert.ok(r.title && r.body.length > 200, `${slug} has built-in body copy`);
      assert.ok(!r.body.includes("<script"), `${slug} body is plain text`);
    } else {
      const c = d.content as PageContent;
      assert.ok(Object.keys(c).length >= 3, `${slug} has structured fields`); // help has three: heading, intro, guides
    }
  }

  // Homepage copy and Hindi fallback
  const homeEn = defaults("home", "en").content as PageContent;
  assert.equal(txt(homeEn, "heroTitle"), "Your yatra, sorted with the people who live there.");
  assert.equal(pairList(homeEn, "trustItems").length, 4);
  assert.equal(lineList(homeEn, "ownerPromises").length, 3);
  assert.equal(txt(homeEn, "topLinkHref"), "/search");
  assert.equal(txt(homeEn, "blogLinkHref"), "/blog");
  const homeHi = defaults("home", "hi").content as PageContent;
  assert.match(txt(homeHi, "heroTitle"), /[\u0900-\u097F]/, "Hindi homepage title is translated");
  assert.equal(txt(homeHi, "topLinkHref"), "/search", "links are not translated");
  assert.equal(lineList(homeHi, "ownerPromises").length, 3);
  assert.match(lineList(homeHi, "ownerPromises")[0], /[\u0900-\u097F]/, "Hindi promises are translated");
  assert.notEqual(txt(homeEn, "heroTitle"), txt(homeHi, "heroTitle"));

  // Other structured pages
  const aboutEn = defaults("about", "en").content as PageContent;
  assert.equal(pairList(aboutEn, "trustItems").length, 4);
  assert.equal(pairList(aboutEn, "valuesItems").length, 4);
  assert.equal(pairList(aboutEn, "stepsItems").length, 3);
  assert.equal(faqList(aboutEn, "faqs").length, 4);
  assert.match(txt(aboutEn, "storyBody"), /\n\n/, "story paragraphs are separated by a blank line");

  const savedContact = process.env.CONTACT_EMAIL, savedPartner = process.env.PARTNER_EMAIL;
  try {
    process.env.CONTACT_EMAIL = "hello@example.com";
    process.env.PARTNER_EMAIL = "partners@example.com";
    const contact = defaults("contact", "en").content as PageContent;
    assert.equal(txt(contact, "generalEmail"), "hello@example.com", "contact email comes from the environment");
    assert.equal(txt(contact, "partnerEmail"), "partners@example.com");
    assert.equal(faqList(contact, "faqs").length, 3);
    delete process.env.CONTACT_EMAIL;
    assert.equal(txt(defaults("contact", "en").content as PageContent, "generalEmail"), "", "missing env hides the email");
  } finally {
    if (savedContact === undefined) delete process.env.CONTACT_EMAIL; else process.env.CONTACT_EMAIL = savedContact;
    if (savedPartner === undefined) delete process.env.PARTNER_EMAIL; else process.env.PARTNER_EMAIL = savedPartner;
  }

  const biz = defaults("for-business", "en").content as PageContent;
  const bizFaq = faqList(biz, "faqs").map((f) => f.a).join(" ");
  assert.ok(bizFaq.includes(`${GST_RATE}%`), "GST rate is in the plan FAQ");
  assert.ok(bizFaq.includes(`${GRACE_DAYS} extra days`), "grace days are in the plan FAQ");
  assert.ok(bizFaq.includes(`${REFERRAL_PCT}%`), "referral discount is in the plan FAQ");
  assert.equal(pairList(biz, "stepsItems").length, 3);
  assert.ok(!bizFaq.includes("rank higher"), "paid plans do not promise a ranking boost");

  // Legal copy covers the policies the requirements ask for
  const refund = defaults("refund-policy", "en").content as RichText;
  assert.match(refund.body, /full refund/i);
  assert.match(refund.body, /GST/);
  assert.match((defaults("sponsored-content-policy", "en").content as RichText).body, /Sponsored/);
  assert.match((defaults("privacy", "en").content as RichText).body, /analytics/i);
  assert.match((defaults("terms", "en").content as RichText).body, /review guidelines/i);

  // --- safe links ----------------------------------------------------------------------------
  for (const ok of ["/search?q=Taxi", "/for-business#pricing", "#pricing", "https://example.com/a", "mailto:hello@example.com", "tel:+911234567890"])
    assert.equal(safePageHref(ok), ok, `accepts ${ok}`);
  for (const bad of ["javascript:alert(1)", "//evil.example", "data:text/html,x", "search", "vbscript:x", "http://"])
    assert.equal(safePageHref(bad), null, `rejects ${bad}`);

  // --- merging overrides onto built-in copy -------------------------------------------------
  const baseHome = defaults("home", "en");
  const baseHomeContent = baseHome.content as PageContent;
  const merged = mergeContent("home", baseHomeContent, {
    heroTitle: "Custom title", catsHeading: "Pick a category", trustItems: [{ a: "One", b: "Two" }], unknown: "ignored",
  }) as PageContent;
  assert.equal(txt(merged, "heroTitle"), "Custom title");
  assert.equal(txt(merged, "catsHeading"), "Pick a category");
  assert.equal(txt(merged, "heroLede"), txt(baseHomeContent, "heroLede"), "untouched fields keep built-in copy");
  assert.deepEqual(pairList(merged, "trustItems"), [{ a: "One", b: "Two" }]);
  assert.equal("unknown" in merged, false, "unknown fields are dropped");

  const bad = mergeContent("home", baseHomeContent, {
    heroTitle: "", heroLede: "x".repeat(700), ownerPrimaryHref: "javascript:alert(1)", topLinkHref: "//evil.example",
    trustItems: [{ a: "Only title" }], ownerPromises: [1, "ok", "y".repeat(400)],
  }) as PageContent;
  assert.equal(txt(bad, "heroTitle"), txt(baseHomeContent, "heroTitle"), "required empty falls back");
  assert.equal(txt(bad, "heroLede"), txt(baseHomeContent, "heroLede"), "too long falls back");
  assert.equal(txt(bad, "ownerPrimaryHref"), txt(baseHomeContent, "ownerPrimaryHref"), "unsafe link falls back");
  assert.equal(txt(bad, "topLinkHref"), txt(baseHomeContent, "topLinkHref"), "protocol-relative link falls back");
  assert.deepEqual(pairList(bad, "trustItems"), pairList(baseHomeContent, "trustItems"), "all-invalid rows fall back");
  assert.deepEqual(lineList(bad, "ownerPromises"), ["ok"], "invalid list entries are dropped");

  const cleared = mergeContent("home", baseHomeContent, { trustItems: [], ownerPromises: [], topLinkLabel: "", topLinkHref: "" }) as PageContent;
  assert.deepEqual(pairList(cleared, "trustItems"), [], "an empty saved list hides the section");
  assert.deepEqual(lineList(cleared, "ownerPromises"), []);
  assert.equal(txt(cleared, "topLinkLabel"), "", "optional fields can be cleared");

  const richBase = defaults("privacy", "en").content as RichText;
  const richMerged = mergeContent("privacy", richBase, { title: "Our privacy policy", body: "Only body" }) as RichText;
  assert.equal(richMerged.title, "Our privacy policy");
  assert.equal(richMerged.body, "Only body");
  assert.equal(richMerged.intro, richBase.intro, "untouched rich fields keep built-in copy");
  assert.deepEqual(mergeContent("privacy", richBase, "not an object"), richBase, "bad override keeps built-in copy");

  // --- validation ----------------------------------------------------------------------------
  for (const slug of ["home", "about", "contact", "for-business"] as const)
    assert.ok(validatePageInput(slug, structured(slug)).ok, `${slug} built-in copy validates`);
  assert.equal(validatePageInput("home", structured("home", {}, { heroTitle: "" })).ok, false, "required field");
  assert.equal(validatePageInput("home", structured("home", {}, { ownerPrimaryHref: "javascript:alert(1)" })).ok, false, "unsafe link rejected");
  assert.equal(validatePageInput("home", structured("home", {}, { ownerPrimaryHref: "//evil.example" })).ok, false, "protocol-relative link rejected");
  assert.equal(validatePageInput("home", structured("home", {}, { ownerPromises: Array.from({ length: 7 }, (_, i) => `Promise ${i}`) })).ok, false, "max 6 promises");
  assert.equal(validatePageInput("home", structured("home", {}, { trustItems: [{ a: "", b: "x" }] })).ok, false, "every row needs both fields");
  assert.equal(validatePageInput("home", structured("home", {}, { trustItems: [{ a: "x", b: "y" }, { a: "z", b: "w" }, { a: "1", b: "2" }, { a: "3", b: "4" }, { a: "5", b: "6" }, { a: "7", b: "8" }, { a: "9", b: "10" }, { a: "11", b: "12" }, { a: "13", b: "14" }] })).ok, false, "max 8 rows");
  assert.equal(validatePageInput("home", structured("home", { seoTitle: "x".repeat(71) })).ok, false, "SEO title max 70");
  assert.equal(validatePageInput("home", structured("home", { metaDescription: "x".repeat(301) })).ok, false, "meta description max 300");
  assert.equal(validatePageInput("contact", structured("contact", {}, { generalEmail: "not-an-email" })).ok, false, "email checked");
  assert.ok(validatePageInput("contact", structured("contact", {}, { generalEmail: "" })).ok, "empty email hides the address");
  assert.equal(validatePageInput("home", { published: true, seoTitle: "", metaDescription: "", content: null }).ok, false, "content required");
  assert.equal(validatePageInput("home", structured("home", {}, { trustItems: null as unknown as [] })).ok, false, "items must be a list");

  const richOk = validatePageInput("privacy", { published: true, seoTitle: "Privacy", metaDescription: "How we handle data", content: { ...richBase, body: "## New section\n\nText" } });
  assert.ok(richOk.ok);
  assert.equal(validatePageInput("privacy", { published: true, seoTitle: "", metaDescription: "", content: { ...richBase, body: "  " } }).ok, false, "rich body required");
  assert.equal(validatePageInput("privacy", { published: true, seoTitle: "", metaDescription: "", content: { ...richBase, title: "" } }).ok, false, "rich title required");
  assert.equal(validatePageInput("privacy", { published: true, seoTitle: "", metaDescription: "", content: { ...richBase, body: "x".repeat(50001) } }).ok, false, "rich body max 50,000");

  // --- stored JSON, drafts and published overrides ------------------------------------------
  assert.equal(parseStored("{bad"), null);
  assert.equal(parseStored(JSON.stringify({ published: true })), null, "missing content");
  assert.equal(parseStored(JSON.stringify({ published: true, content: "text" })), null, "content must be an object");
  const parsed = parseStored(JSON.stringify({ published: 1, seoTitle: "x".repeat(80), metaDescription: "y".repeat(400), content: { title: "T" } }));
  assert.ok(parsed);
  assert.equal(parsed.published, false, "only true counts as published");
  assert.equal(parsed.seoTitle.length, 70);
  assert.equal(parsed.metaDescription.length, 300);

  const baseTerms = defaults("terms", "en");
  const storedDraft = { published: false, seoTitle: "Draft title", metaDescription: "", content: { title: "Draft title", intro: "Draft intro", body: "Draft body" }, updatedAt: new Date() };
  const draftView = resolvePage("terms", "en", storedDraft);
  assert.equal(draftView.custom, false, "unpublished override stays hidden");
  assert.equal((draftView.content as RichText).title, (baseTerms.content as RichText).title, "visitors see built-in copy");
  assert.equal(draftView.seoTitle, baseTerms.seoTitle, "draft SEO is hidden too");
  assert.equal(resolvePage("terms", "en", null).custom, false);

  const pubView = resolvePage("terms", "en", { ...storedDraft, published: true });
  assert.equal(pubView.custom, true);
  assert.equal((pubView.content as RichText).title, "Draft title");
  assert.equal(pubView.seoTitle, "Draft title");
  assert.equal(resolvePage("terms", "en", { ...storedDraft, published: true, seoTitle: "", metaDescription: "" }).seoTitle, baseTerms.seoTitle, "empty SEO falls back");

  const res = validatePageInput("home", structured("home", { published: true, seoTitle: "Home title", metaDescription: "Home description" }, { heroTitle: "Custom home title" }));
  assert.ok(res.ok);
  const roundTrip = parseStored(JSON.stringify(res.value));
  assert.ok(roundTrip);
  const view = resolvePage("home", "en", { ...roundTrip, updatedAt: new Date() });
  assert.equal(view.custom, true);
  assert.equal(txt(view.content as PageContent, "heroTitle"), "Custom home title");
  assert.equal(txt(view.content as PageContent, "heroLede"), txt(baseHomeContent, "heroLede"), "unset fields fall back on read");
  assert.equal(view.seoTitle, "Home title");
  assert.equal(view.metaDescription, "Home description");

  // Hindi and English overrides are independent
  const hiView = resolvePage("home", "hi", { published: true, seoTitle: "", metaDescription: "", content: { heroTitle: "Custom hi" } });
  assert.equal(txt(hiView.content as PageContent, "heroTitle"), "Custom hi", "a published override wins for its own language");
  assert.equal(txt(hiView.content as PageContent, "heroLede"), txt(homeHi, "heroLede"), "other Hindi fields keep the Hindi built-in copy");
  assert.equal(resolvePage("home", "hi", null).custom, false);
}

main();
console.log("pages-check ok");
