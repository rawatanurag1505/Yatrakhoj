import assert from "node:assert";
import { db } from "../lib/db";
import { saveSettings, siteSettings, tellAdmins } from "../lib/settings";

// Admin settings: defaults, save and clear, refused values, and the alert switches. Puts back whatever settings were there.
(async () => {
  const before = await db.setting.findMany({ where: { key: { startsWith: "site." } } });
  const admin = await db.user.create({ data: { mobile: "9100000099", name: "zzsettings admin", isAdmin: true } });
  const alerts = () => db.inboxItem.count({ where: { userId: admin.id } });
  try {
    await db.setting.deleteMany({ where: { key: { startsWith: "site." } } });
    assert.deepEqual(await siteSettings(), { phone: "", whatsapp: "", address: "", links: {}, title: "", description: "", google: "", ga: "", clarity: "", alertEmail: "", off: [] });

    assert.equal(await saveSettings({ phone: "+91 98765-43210", whatsapp: "98765 43210", ga: "G-ABC123", links: JSON.stringify({ instagram: "https://instagram.com/yk", facebook: "" }) }), null);
    let s = await siteSettings();
    assert.equal(s.phone, "+91 98765-43210");
    assert.equal(s.whatsapp, "919876543210");
    assert.equal(s.ga, "G-ABC123");
    assert.equal(await saveSettings({ ga: "GTM-ABC1234", clarity: "abc123defg" }), null);
    assert.deepEqual(s.links, { instagram: "https://instagram.com/yk" });

    for (const bad of [{ phone: "call me" }, { whatsapp: "12345" }, { ga: "UA-1" }, { ga: "GTM-A1');alert(1)" }, { clarity: "ab\"cdefgh" }, { google: '<meta content="x">' }, { alertEmail: "nope" }, { title: "x".repeat(71) }, { links: JSON.stringify({ x: "javascript:alert(1)" }) }, { secret: "1" }])
      assert.ok(await saveSettings(bad as unknown as Record<string, string>), JSON.stringify(bad));
    assert.ok(await saveSettings({ address: "Chopta", phone: "bad" }));
    assert.equal((await siteSettings()).address, "", "one refused value writes nothing");

    assert.equal(await saveSettings({ phone: "", links: "{}" }), null);
    s = await siteSettings();
    assert.equal(s.phone, "");
    assert.deepEqual(s.links, {});
    assert.equal(await db.setting.count({ where: { key: "site.phone" } }), 0);

    await tellAdmins("message", "zz one", "/admin/messages");
    assert.equal(await alerts(), 1);
    await saveSettings({ "alert.message": "off" });
    await tellAdmins("message", "zz two", "/admin/messages");
    assert.equal(await alerts(), 1, "switched off");
    await tellAdmins("listing", "zz three", "/admin/approvals");
    assert.equal(await alerts(), 2, "the other switches are untouched");
    await saveSettings({ "alert.message": "", alertEmail: "zzalerts@example.com" });
    await tellAdmins("message", "zz four", "/admin/messages"); // prints a dev email
    assert.equal(await alerts(), 3);
    console.log("settings: all passed");
  } finally {
    await db.setting.deleteMany({ where: { key: { startsWith: "site." } } });
    for (const { key, value } of before) await db.setting.create({ data: { key, value } });
    await db.hit.deleteMany({ where: { key: "alert-email" } });
    await db.inboxItem.deleteMany({ where: { text: { startsWith: "zz " } } });
    await db.user.delete({ where: { id: admin.id } });
    await db.$disconnect();
  }
})().catch((e) => { console.error(e); process.exit(1); });
