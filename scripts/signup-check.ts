// Self-check for sign-up without SMS codes. Run: npx tsx --env-file=.env scripts/signup-check.ts
import assert from "node:assert/strict";
import { emailLogin, registerWithPassword, requestReset } from "../lib/account";
import { db } from "../lib/db";
import { confirmLink } from "../lib/email";
import { confirmEmail, saveEmailPref } from "../lib/preferences";

const who = { name: "Check User", mobile: "1112223335", email: "signup-check@example.com", password: "check-pass-123" };
const clean = async () => { await db.hit.deleteMany({ where: { key: { startsWith: "confirm:" } } }); await db.user.deleteMany({ where: { OR: [{ mobile: { in: [who.mobile, "1112223336"] } }, { email: who.email }] } }); };

async function main() {
  await clean();
  process.env.OTP_ENABLED = "1";
  assert.equal((await registerWithPassword(who)).ok, false, "refused while codes are on");
  process.env.OTP_ENABLED = "0";
  assert.equal((await registerWithPassword(who)).ok, true);
  assert.ok(await emailLogin(who.email, who.password), "can log in at once");

  // the address is not proven until its link is opened by the signed-in owner
  assert.ok(!process.env.RESEND_API_KEY, "this check must not send real mail");
  const me = () => db.user.findUniqueOrThrow({ where: { mobile: who.mobile } });
  const resetMails = async () => { const sent: string[] = [], log = console.log; console.log = (s: string) => { sent.push(s); }; try { await requestReset(who.email); } finally { console.log = log; } return sent.length; };
  const u = await me(), token = new URL(confirmLink(u.id, who.email)).searchParams.get("t")!;
  assert.equal(u.emailVerifiedAt, null);
  assert.equal(await resetMails(), 0, "no reset link to an unproven address");
  assert.equal(await confirmEmail({ ...u, id: u.id + 1 }, u.id, token), "other", "someone else's session");
  assert.equal(await confirmEmail(u, u.id, "wrong"), "bad");
  assert.equal((await me()).emailVerifiedAt, null);
  process.env.OTP_ENABLED = "1";
  assert.equal(await emailLogin(who.email, who.password), null, "with codes on, only a confirmed address logs in");
  process.env.OTP_ENABLED = "0";
  assert.equal(await confirmEmail(u, u.id, token), "ok");
  assert.equal(await resetMails(), 1);

  // a new address starts unconfirmed, even with codes off
  assert.ok((await saveEmailPref(await me(), "signup-check-2@example.com", false)).ok);
  assert.equal((await me()).emailVerifiedAt, null);
  assert.equal(await confirmEmail(await me(), u.id, token), "bad", "the old address's link is dead");
  // without a mail provider, saving just saves
  const env = process.env as Record<string, string | undefined>, was = env.NODE_ENV;
  env.NODE_ENV = "production";
  try { assert.equal((await saveEmailPref(await me(), who.email, false)).message, "Saved."); } finally { env.NODE_ENV = was; }
  assert.equal(await emailLogin(who.email, "wrong-pass-123"), null);
  assert.equal((await registerWithPassword({ ...who, email: "other@example.com", password: "another-pass-1" })).ok, false, "a taken number is never taken over");
  assert.equal((await registerWithPassword({ ...who, mobile: "1112223336" })).ok, false, "a taken email is refused");
  assert.equal((await registerWithPassword({ ...who, mobile: "1112223336", email: "x@example.com", password: "short" })).ok, false);
  console.log("signup-check: all passed");
}
main().finally(async () => { await clean(); await db.$disconnect(); });
