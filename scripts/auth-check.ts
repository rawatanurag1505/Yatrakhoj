// Self-check for the OTP rules (AUTH-01, AUTH-08). Run: npx tsx scripts/auth-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { sendSms } from "../lib/notify";
import { digest, requestOtp, verifyOtp, hashPassword, checkPassword } from "../lib/auth";

const m = "1112223334";
const reset = () => db.otp.deleteMany({ where: { mobile: m } });

async function main() {
  await reset();
  assert.equal((await requestOtp(m)).ok, true);
  assert.equal((await requestOtp(m)).ok, false, "resend inside 30 s is refused");

  // known code, then the happy path creates the account and consumes the code
  await db.otp.update({ where: { mobile: m }, data: { codeHash: digest("123456") } });
  const ok = await verifyOtp(m, "123456");
  assert.ok(ok.ok && ok.value.mobile === m);
  assert.equal((await verifyOtp(m, "123456")).ok, false, "code is single use");

  // 5 wrong codes block the number, and then even the right code fails
  await reset();
  await requestOtp(m);
  await db.otp.update({ where: { mobile: m }, data: { codeHash: digest("123456") } });
  for (let i = 0; i < 5; i++) assert.equal((await verifyOtp(m, "000000")).ok, false);
  const blocked = await verifyOtp(m, "123456");
  assert.ok(!blocked.ok && blocked.error.includes("hour"));
  await db.otp.update({ where: { mobile: m }, data: { sentAt: new Date(0) } });
  assert.equal((await requestOtp(m)).ok, false, "blocked number can't get a new code");

  // expired code
  await reset();
  await requestOtp(m);
  await db.otp.update({ where: { mobile: m }, data: { codeHash: digest("123456"), expiresAt: new Date(Date.now() - 1) } });
  assert.equal((await verifyOtp(m, "123456")).ok, false);

  // 6th send in an hour is refused
  await reset();
  for (let i = 0; i < 5; i++) {
    assert.equal((await requestOtp(m)).ok, true);
    await db.otp.update({ where: { mobile: m }, data: { sentAt: new Date(0) } });
  }
  assert.equal((await requestOtp(m)).ok, false);

  const h = hashPassword("s3cret");
  assert.ok(checkPassword("s3cret", h) && !checkPassword("wrong", h) && !checkPassword("x", null));

  // MSG91: fetch stubbed, so nothing is really sent
  const sent: { url: string; init: RequestInit }[] = [], realFetch = globalThis.fetch;
  let reply = { type: "success", message: "req1" };
  globalThis.fetch = (async (url: string, init: RequestInit) => (sent.push({ url, init }), Response.json(reply))) as typeof fetch;
  Object.assign(process.env, { MSG91_AUTH_KEY: "k", MSG91_TEMPLATE_OTP: "tpl_otp", MSG91_TEMPLATE_RENEWAL: "tpl_ren" });
  try {
    await sendSms("9876543210", "renewal", "growth", "A very long homestay name that goes past thirty", 7, 12);
    const body = JSON.parse(String(sent[0].init.body));
    assert.equal(sent[0].url, "https://control.msg91.com/api/v5/flow");
    assert.equal((sent[0].init.headers as Record<string, string>).authkey, "k");
    assert.deepEqual(body, { template_id: "tpl_ren", short_url: "0", recipients: [{ mobiles: "919876543210", VAR1: "growth", VAR2: "A very long homestay name that", VAR3: "7", VAR4: "12" }] });
    reply = { type: "error", message: "Invalid template" };
    await assert.rejects(sendSms("9876543210", "otp", "123456"), /Invalid template/);
    await reset();
    assert.deepEqual(await requestOtp(m), { ok: false, error: "We couldn't send the code right now. Try again in a minute." });
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.MSG91_AUTH_KEY;
  }

  await reset();
  await db.user.deleteMany({ where: { mobile: m } });
  console.log("auth-check: all passed");
}
main().finally(() => db.$disconnect());
