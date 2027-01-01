// Self-check for lib/staff.ts and lib/preferences.ts .
// Throwaway users; the business is borrowed and restored. Run: npx tsx --env-file=.env scripts/staff-prefs-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { dropPushSub, getPrefs, parsePushSub, saveEmailPref, savePrefs, savePushSub } from "../lib/preferences";
import { ownBusinesses } from "../lib/session";
import { answerInvite, listStaff, removeStaff, setStaff } from "../lib/staff";

const TAG = Date.now().toString().slice(-8);
const m = (p: string) => `${p}${TAG}`;

async function main() {
  const [owner, other, member, reader] = await Promise.all(["82", "83", "84", "85"].map((p) => db.user.create({ data: { mobile: m(p) } })));
  const b = await db.business.findFirstOrThrow({ where: { status: "approved" } });
  const was = { ownerId: b.ownerId };
  await db.business.update({ where: { id: b.id }, data: { ownerId: owner.id } });
  await db.businessStaff.deleteMany({ where: { businessId: b.id } });
  const newbie = m("86");
  try {
    // staff: validation, who may manage, upsert, audit
    assert.equal((await setStaff(owner, b.id, "12345", ["enquiries"])).ok, false, "10 digits");
    assert.equal((await setStaff(owner, b.id, member.mobile, [])).ok, false, "a permission is needed");
    assert.equal((await setStaff(owner, b.id, member.mobile, ["nonsense" as never])).ok, false, "unknown permission only");
    assert.match((await setStaff(owner, b.id, owner.mobile, ["photos"])).message, /owner's own/);
    assert.equal((await setStaff(other, b.id, member.mobile, ["photos"])).notFound, true, "a stranger");
    assert.ok((await setStaff(owner, b.id, member.mobile, ["reviews", "enquiries", "bogus" as never])).ok);
    assert.equal((await db.businessStaff.findFirstOrThrow({ where: { businessId: b.id, userId: member.id } })).perms, "enquiries,reviews", "in a fixed order, unknown dropped");
    assert.ok((await setStaff(owner, b.id, member.mobile, ["photos"])).ok);
    assert.equal(await db.businessStaff.count({ where: { businessId: b.id } }), 1, "updating doesn't add a second row");

    // an invite grants nothing until accepted
    const can = () => db.business.count({ where: { id: b.id, ...ownBusinesses(member, "photos") } });
    assert.equal(await can(), 0);
    assert.equal(await answerInvite(other, b.id, true), false, "someone else can't accept it");
    assert.equal(await answerInvite(member, b.id, true), false, "an unproven number can't accept while codes are on");
    assert.ok(await answerInvite({ ...member, mobileVerifiedAt: new Date() }, b.id, true));
    assert.equal(await can(), 1);
    assert.equal((await setStaff(member, b.id, other.mobile, ["photos"])).notFound, true, "staff can't add staff");
    assert.equal(await listStaff(member, b.id), null, "or see the list");
    assert.equal((await setStaff(owner, b.id, newbie, ["photos"])).ok, false, "no account, no invite");
    assert.equal(await db.user.findUnique({ where: { mobile: newbie } }), null, "and no number is reserved");
    assert.ok((await setStaff(owner, b.id, other.mobile, ["photos"])).ok);
    assert.deepEqual((await listStaff(owner, b.id))!.map((s) => s.perms), ["photos", "photos"]);
    assert.ok(await db.auditLog.findFirst({ where: { actorId: owner.id, action: "staff.set", target: `business:${b.id}` } }));
    assert.equal((await removeStaff(other, b.id, member.id)).notFound, true);
    assert.equal((await removeStaff(owner, b.id, reader.id)).notFound, true, "not on the list");
    assert.ok((await removeStaff(owner, b.id, member.id)).ok);
    assert.equal(await db.businessStaff.count({ where: { businessId: b.id, userId: member.id } }), 0);

    // preferences: partial updates, opt-ins live on the user's own mobile
    let p = await getPrefs(reader);
    assert.ok(Object.values(p.preferences).every((v) => v === false));
    await savePrefs(reader, { "whatsapp:alerts": true, "push:marketing": true });
    await savePrefs(reader, { "push:marketing": false }); // others untouched
    p = await getPrefs(reader);
    assert.deepEqual(p.preferences, { "whatsapp:alerts": true, "whatsapp:marketing": false, "push:alerts": false, "push:marketing": false });
    assert.equal((await db.optIn.findFirstOrThrow({ where: { mobile: reader.mobile } })).source, "dashboard");

    // email: bad address, add (unconfirmed), summary toggle, remove
    assert.equal((await saveEmailPref(reader, "not-an-email", true)).ok, false);
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: reader.id } })).email, null, "a bad address saves nothing");
    const e1 = await saveEmailPref(reader, "  Reader@Example.com ", true);
    assert.ok(e1.ok);
    let ru = await db.user.findUniqueOrThrow({ where: { id: reader.id } });
    assert.equal(ru.email, "reader@example.com"); assert.equal(ru.emailVerifiedAt, null);
    p = await getPrefs(ru);
    assert.deepEqual(p.email, { address: "reader@example.com", confirmed: false, weeklySummary: true });
    await db.user.update({ where: { id: reader.id }, data: { emailVerifiedAt: new Date() } });
    ru = await db.user.findUniqueOrThrow({ where: { id: reader.id } });
    assert.equal((await saveEmailPref(ru, "reader@example.com", false)).message, "Saved.", "same confirmed address: no new link");
    assert.equal((await getPrefs(ru)).email.weeklySummary, false);
    assert.equal((await getPrefs(ru)).email.confirmed, true, "still confirmed");
    assert.ok((await saveEmailPref(ru, "", true)).ok);
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: reader.id } })).email, null);
    assert.equal((await getPrefs(ru)).email.weeklySummary, false, "no address, no summary");

    // push: web subscriptions and phone tokens
    assert.equal(parsePushSub({}), null);
    for (const endpoint of ["https://push.example.com/x", "http://fcm.googleapis.com/x", "https://127.0.0.1/x", "https://fcm.googleapis.com:8443/x", "https://fcm.googleapis.com.evil.example/x"])
      assert.equal(parsePushSub({ endpoint, keys: { p256dh: "k", auth: "a" } }), null, endpoint);
    assert.equal(parsePushSub({ platform: "windows", token: "x".repeat(20) }), null);
    assert.equal(parsePushSub({ platform: "ios", token: "short" }), null);
    assert.equal(await savePushSub(reader, { nonsense: 1 }), false);
    const tok = `tok-${TAG}-${"a".repeat(20)}`;
    assert.ok(await savePushSub(reader, { platform: "android", token: tok }));
    assert.ok(await savePushSub(reader, { platform: "android", token: tok }), "again is fine");
    assert.ok(await savePushSub(reader, { endpoint: `https://fcm.googleapis.com/fcm/send/${TAG}`, keys: { p256dh: "k", auth: "a" } }));
    assert.equal((await getPrefs(reader)).push.devices, 2);
    assert.deepEqual((await db.pushSub.findMany({ where: { userId: reader.id }, orderBy: { id: "asc" } })).map((s) => s.platform), ["android", "web"]);
    assert.equal(await dropPushSub(other, tok), false, "someone else's device");
    assert.ok(await dropPushSub(reader, tok));
    assert.equal((await getPrefs(reader)).push.devices, 1);
    // a token that moves to another account follows its new owner
    assert.ok(await savePushSub(other, { endpoint: `https://fcm.googleapis.com/fcm/send/${TAG}`, keys: { p256dh: "k", auth: "a" } }));
    assert.equal((await getPrefs(reader)).push.devices, 0);
  } finally {
    await db.businessStaff.deleteMany({ where: { businessId: b.id } });
    await db.business.update({ where: { id: b.id }, data: was });
    await db.optIn.deleteMany({ where: { mobile: { in: [owner.mobile, other.mobile, member.mobile, reader.mobile] } } });
    await db.auditLog.deleteMany({ where: { actorId: owner.id } }).catch(() => {});
    const users = await db.user.findMany({ where: { mobile: { in: [owner.mobile, other.mobile, member.mobile, reader.mobile, newbie] } } });
    await db.pushSub.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
    await db.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
    await db.$disconnect();
  }
  console.log("staff-prefs-check ok");
}
main();
