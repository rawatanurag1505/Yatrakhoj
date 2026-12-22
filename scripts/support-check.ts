// Support requests (lib/support.ts): who can see and answer what, how the status moves, the daily limit, account deletion.
// npx tsx --env-file=.env scripts/support-check.ts   (use a test database)
import assert from "node:assert/strict";
import { deleteAccount } from "../lib/account";
import { db } from "../lib/db";
import { adminReply, DAILY_LIMIT, myRequests, openRequest, ownerReply, statusOf } from "../lib/support";

const T = "supportcheck";

async function main() {
  const users: number[] = [];
  const person = async (n: number) => {
    const u = await db.user.create({ data: { mobile: `${T}-${n}-${Date.now()}`, name: `${T} ${n}` } });
    users.push(u.id);
    return u;
  };
  try {
    const a = await person(1), b = await person(2);
    const other = await db.business.findFirst({ where: { OR: [{ ownerId: null }, { ownerId: { not: a.id } }] }, select: { id: true } });
    const input = { topic: "Plan or payment", subject: `${T} first`, message: "Ten characters at least.", businessId: String(other?.id ?? 999999) };
    assert.ok("error" in (await openRequest(a, { ...input, message: "short" })));
    assert.ok("error" in (await openRequest(a, { ...input, topic: "Anything" })));
    const r = await openRequest(a, input);
    assert.ok("id" in r);
    const mine = async () => (await myRequests(a.id)).find((m) => m.id === r.id)!;
    assert.equal((await mine()).businessId, null, "someone else's listing is not attached");
    assert.equal(statusOf(await mine()), "waiting");

    // another account can neither see nor answer it
    assert.deepEqual(await myRequests(b.id), []);
    assert.equal(await ownerReply(b.id, r.id, "let me in"), "That request was not found.");
    assert.equal((await mine()).replies.length, 0);

    assert.ok(await adminReply(r.id, "We are looking."));
    assert.equal(statusOf(await mine()), "replied");
    assert.equal(await db.inboxItem.count({ where: { userId: a.id, href: { contains: `open=${r.id}` } } }), 1);
    assert.ok(await ownerReply(a.id, r.id, "   "), "an empty reply is refused");
    assert.equal(await ownerReply(a.id, r.id, "Still broken."), null);
    assert.equal(statusOf(await mine()), "waiting");
    await db.contactMessage.update({ where: { id: r.id }, data: { handled: true } });
    assert.equal(statusOf(await mine()), "closed");

    // a public contact message is answered by email, never here
    const pub = await db.contactMessage.create({ data: { name: T, email: "x@example.com", reason: "Traveller support", subject: `${T} public`, message: "Hello there, a question." } });
    assert.equal(await adminReply(pub.id, "Hi"), null);
    assert.equal(await db.contactReply.count({ where: { messageId: pub.id } }), 0);

    for (let i = 1; i < DAILY_LIMIT; i++) assert.ok("id" in (await openRequest(a, { ...input, subject: `${T} ${i}` })));
    assert.ok("error" in (await openRequest(a, { ...input, subject: `${T} too many` })));

    assert.equal(await deleteAccount(a), null);
    assert.equal(await db.contactMessage.count({ where: { userId: a.id } }), 0);
    assert.equal(await db.contactReply.count({ where: { messageId: r.id } }), 0);
    console.log("support check ok");
  } finally {
    await db.contactMessage.deleteMany({ where: { OR: [{ userId: { in: users } }, { subject: { startsWith: T } }] } });
    await db.inboxItem.deleteMany({ where: { text: { contains: T } } });
    await db.notification.deleteMany({ where: { mobile: { startsWith: T } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
