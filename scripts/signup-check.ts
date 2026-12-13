// Self-check for sign-up without SMS codes. Run: npx tsx --env-file=.env scripts/signup-check.ts
import assert from "node:assert/strict";
import { emailLogin, registerWithPassword } from "../lib/account";
import { db } from "../lib/db";

const who = { name: "Check User", mobile: "1112223335", email: "signup-check@example.com", password: "check-pass-123" };
const clean = () => db.user.deleteMany({ where: { OR: [{ mobile: { in: [who.mobile, "1112223336"] } }, { email: who.email }] } });

async function main() {
  await clean();
  process.env.OTP_ENABLED = "1";
  assert.equal((await registerWithPassword(who)).ok, false, "refused while codes are on");
  process.env.OTP_ENABLED = "0";
  assert.equal((await registerWithPassword(who)).ok, true);
  assert.ok(await emailLogin(who.email, who.password), "can log in at once");
  assert.equal(await emailLogin(who.email, "wrong-pass-123"), null);
  assert.equal((await registerWithPassword({ ...who, email: "other@example.com", password: "another-pass-1" })).ok, false, "a taken number is never taken over");
  assert.equal((await registerWithPassword({ ...who, mobile: "1112223336" })).ok, false, "a taken email is refused");
  assert.equal((await registerWithPassword({ ...who, mobile: "1112223336", email: "x@example.com", password: "short" })).ok, false);
  console.log("signup-check: all passed");
}
main().finally(async () => { await clean(); await db.$disconnect(); });
