// PROF-08, MEDIA-08, NOT-07, PROF-10: reports (and their limits), the inbox and the FAQ cap. Run: npx tsx scripts/reports-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { faqText } from "../lib/details";
import { inbox, markAllRead, notifyOwner, notifyUsers, unreadCount } from "../lib/inbox";
import { fileReport, MAX_PER_DAY, openReports, REASONS, resolveReports } from "../lib/reports";

(async () => {
  assert.equal(faqText("a | b\nno answer\nc | d | e\n| x", "free"), "a | b\nc | d / e");
  assert.equal(faqText(Array(9).fill("q | a").join("\n"), "free").split("\n").length, 3, "free plan cap");
  assert.equal(faqText(Array(9).fill("q | a").join("\n"), "growth").split("\n").length, 9);

  const owner = await db.user.create({ data: { mobile: "9200000001" } }), dest = await db.destination.findFirstOrThrow(), cat = await db.category.findFirstOrThrow();
  const mk = (n: number, status = "approved") => db.business.create({ data: { slug: `rep-${n}-${Date.now().toString(36)}`, name: `Rep ${n}`, description: "d", ownerName: "o", whatsapp: "919876543210", phone: "+919876543210", address: "a", destinationId: dest.id, categoryId: cat.id, status, ownerId: owner.id } });
  const list = await Promise.all(Array.from({ length: MAX_PER_DAY + 1 }, (_, i) => mk(i))), hidden = await mk(99, "pending"), ids = [...list, hidden].map((b) => b.id);
  const send = (slug: string, ip = "1.1.1.1", over: object = {}) => fileReport({ slug, photoId: null, reason: REASONS[0], note: "x".repeat(900), ip, ...over });
  try {
    assert.equal(await send(list[0].slug, "1.1.1.1", { reason: "bogus" }), "Choose a reason.");
    assert.match(await send(hidden.slug), /isn't available/);
    assert.match(await send(list[0].slug, "1.1.1.1", { photoId: 999999 }), /isn't available/, "someone else's photo id");
    await send(list[0].slug); await send(list[0].slug);
    assert.equal(await db.report.count({ where: { businessId: list[0].id } }), 1, "repeat from one visitor is ignored");
    await send(list[0].slug, "2.2.2.2");
    const g = (await openReports()).find((r) => r.businessId === list[0].id)!;
    assert.ok(g.count === 2 && g.reasons[REASONS[0]] === 2 && g.notes[0].length === 300);
    for (const b of list.slice(1, MAX_PER_DAY)) await send(b.slug);
    assert.match(await send(list[MAX_PER_DAY].slug), /several reports/, "daily cap");
    await resolveReports(list[0].id, null);
    assert.ok(!(await openReports()).some((r) => r.businessId === list[0].id));

    await notifyUsers([owner.id, owner.id], "hello", "/x");
    await notifyOwner(list[0].id, "owner note", "/y", "reviews");
    assert.equal(await unreadCount(owner.id), 2, "duplicates collapse");
    assert.equal((await inbox(owner.id))[0].text, "owner note");
    await markAllRead(owner.id);
    assert.equal(await unreadCount(owner.id), 0);
  } finally {
    await db.business.deleteMany({ where: { id: { in: ids } } });
    await db.user.delete({ where: { id: owner.id } });
  }
  console.log("reports-check ok");
})();
