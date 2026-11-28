// Self-check for social accounts (SOC-01..06). Meta and Google are stubbed: nothing leaves the machine.
// Run: npx tsx --env-file=.env scripts/social-check.ts
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

Object.assign(process.env, { SOCIAL_TOKEN_KEY: randomBytes(32).toString("base64"), META_APP_ID: "app", META_APP_SECRET: "s", GOOGLE_CLIENT_ID: "", SOCIAL_PUBLISH: "instagram", AUTH_SECRET: process.env.AUTH_SECRET || "x" });
const calls: { url: string; body: string }[] = [];
let reply: (url: string) => [number, object] = () => [200, {}];
globalThis.fetch = (async (u: string | URL, init?: RequestInit) => {
  const url = String(u); calls.push({ url, body: String(init?.body ?? "") });
  const [status, j] = reply(url);
  return new Response(JSON.stringify(j), { status });
}) as typeof fetch;

async function main() {
  const { db } = await import("../lib/db");
  const s = await import("../lib/social");

  // tokens: round trip, and a tampered one is refused as dead
  const sealed = s.seal("tok-123");
  assert.equal(s.unseal(sealed), "tok-123");
  assert.ok(!sealed.includes("tok-123"));
  const bad = sealed.slice(0, -2) + (sealed.endsWith("A") ? "BB" : "AA");
  assert.throws(() => s.unseal(bad), (e: unknown) => e instanceof s.SocialError && e.dead);

  // OAuth state must match the cookie, byte for byte
  const st = s.newState(7, "facebook"), nonce = st.split(".")[0];
  assert.deepEqual(s.readState(st, nonce), { bid: 7, platform: "facebook" });
  assert.equal(s.readState(st, nonce + "x"), null);
  assert.equal(s.readState(undefined, nonce), null);
  assert.equal(s.readState(`${nonce}.7.myspace`, nonce), null);

  // SOC-06 gates: keys needed to connect, approval flag needed to publish, YouTube never publishes
  assert.ok(s.canConnect("facebook") && !s.canConnect("youtube"));
  assert.ok(s.canPublish("instagram") && !s.canPublish("facebook") && !s.canPublish("youtube"));
  assert.ok(s.authUrl("instagram", st).includes("instagram_content_publish") && !s.authUrl("instagram", st).includes(".7."));

  // signed image links expire and are bound to the creative
  const exp = Math.floor(Date.now() / 1000) + 60, sig = s.imageSig(5, exp);
  assert.ok(s.imageSigOk(5, exp, sig));
  assert.ok(!s.imageSigOk(6, exp, sig) && !s.imageSigOk(5, exp - 120, s.imageSig(5, exp - 120)) && !s.imageSigOk(5, exp, null));

  // Instagram account from a Meta login: the Page's linked IG account, with the Page token
  reply = (u) => [200, u.includes("/me/accounts") ? { data: [{ id: "p1", name: "Page", access_token: "page-tok", instagram_business_account: { id: "ig1", username: "homestay" } }] } : { access_token: "user-tok" }];
  const got = await s.exchange("instagram", "code");
  assert.deepEqual(got, { externalId: "ig1", name: "@homestay", accessToken: "page-tok" });

  // publish: container then media_publish, token only in the POST body
  calls.length = 0; reply = (u) => [200, { id: u.endsWith("/media") ? "c1" : "post1" }];
  assert.equal(await s.publish({ platform: "instagram", externalId: "ig1", accessToken: s.seal("page-tok") }, "https://x/img.jpg", "hi"), "post1");
  assert.deepEqual(calls.map((c) => c.url.split("/").pop()), ["media", "media_publish"]);
  assert.ok(calls.every((c) => !c.url.includes("page-tok") && c.body.includes("access_token=page-tok")));
  assert.ok(calls[1].body.includes("creation_id=c1"));

  // daily check: a revoked token (Meta code 190) flips to expired, a healthy one stays
  const b = (await db.business.findFirst({ where: { status: "approved" } }))!;
  const ids: number[] = [];
  try {
    await db.socialAccount.deleteMany({ where: { businessId: b.id } });
    for (const [platform, tok] of [["facebook", "good"], ["instagram", "dead"]])
      ids.push((await db.socialAccount.create({ data: { businessId: b.id, platform, externalId: "x", name: platform, accessToken: s.seal(tok) } })).id);
    reply = (u) => (u.includes("access_token=dead") ? [400, { error: { code: 190, message: "revoked" } }] : [200, { id: "x" }]);
    const log = await s.checkSocial();
    const after = await db.socialAccount.findMany({ where: { id: { in: ids } }, orderBy: { id: "asc" } });
    assert.deepEqual(after.map((a) => a.status), ["ok", "expired"]);
    assert.ok(log.some((l) => l.includes(`account:${ids[1]}`)) && !log.some((l) => l.includes("dead") || l.includes("good")), "logs carry no token");
    // tokens are left out unless asked for
    assert.equal((after[0] as Record<string, unknown>).accessToken, undefined);
    // SOC-05: disconnect deletes the row
    await s.disconnect(ids[0]);
    assert.equal(await db.socialAccount.count({ where: { id: ids[0] } }), 0);
  } finally {
    await db.socialAccount.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
  console.log("social-check: all passed");
}
main();
