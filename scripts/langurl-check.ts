// Self-check for language in the URL. Run: npx tsx scripts/langurl-check.ts
import assert from "node:assert/strict";
import { alternates, isHiPath, isLocalized, localize, stripHi } from "../lib/langurl";

// which paths have a Hindi twin: public pages yes; signed-in screens, API, blog, claim pages no
for (const p of ["/", "/chopta", "/chopta/hotels", "/business/x", "/search?q=a", "/help", "/recommended", "/hindi-slug"]) assert.ok(isLocalized(p), p);
for (const p of ["/dashboard", "/dashboard/1/billing", "/admin/payments", "/sales", "/login?next=/x", "/register", "/enquiries", "/trips", "/api/v1/me", "/media/a.webp", "/go/abc", "/claim/t", "/business/x/claim", "/blog", "/blog/some-post", "/developers", "/verify/3", "/invoice/INV-1"]) assert.ok(!isLocalized(p), p);
assert.ok(isLocalized("/dashboards-rock"), "prefix match must stop at a segment boundary");
assert.ok(isLocalized("/businesses"), "not /business/...");

// links
assert.equal(localize("hi", "/"), "/hi");
assert.equal(localize("hi", "/chopta"), "/hi/chopta");
assert.equal(localize("hi", "/business/x#reviews"), "/hi/business/x#reviews");
assert.equal(localize("hi", "/search?q=a"), "/hi/search?q=a");
assert.equal(localize("hi", "/dashboard"), "/dashboard");
assert.equal(localize("hi", "/blog/post"), "/blog/post");
assert.equal(localize("hi", "https://example.com/x"), "https://example.com/x");
assert.equal(localize("hi", "//evil.com"), "//evil.com", "protocol-relative is not ours");
assert.equal(localize("hi", "#top"), "#top");
assert.equal(localize("hi", "/hi/chopta"), "/hi/chopta", "never doubled");
assert.equal(localize("en", "/chopta"), "/chopta");

// stripping
assert.equal(stripHi("/hi"), "/");
assert.equal(stripHi("/hi/chopta/hotels"), "/chopta/hotels");
assert.equal(stripHi("/hi/search?q=a"), "/search?q=a");
assert.equal(stripHi("/hi?x=1"), "/?x=1");
assert.equal(stripHi("/chopta"), "/chopta");
assert.equal(stripHi("/history"), "/history", "only /hi as a whole segment");
assert.ok(isHiPath("/hi") && isHiPath("/hi/x") && !isHiPath("/history") && !isHiPath("/hindi"));

// hreflang pairs
assert.deepEqual(alternates("hi", "/chopta"), { canonical: "/hi/chopta", languages: { en: "/chopta", hi: "/hi/chopta", "x-default": "/chopta" } });
assert.deepEqual(alternates("en", "/"), { canonical: "/", languages: { en: "/", hi: "/hi", "x-default": "/" } });
console.log("langurl-check: all passed");
