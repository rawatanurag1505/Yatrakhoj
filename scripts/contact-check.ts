// One check for the contact form: a good message is stored, a bad one is not, the 5-a-day limit holds, the bot field is ignored.
import assert from "node:assert/strict";
import { db } from "../lib/db";

async function post(fields: Record<string, string>) {
  const { sendMessage } = await import("../app/contact/actions");
  const fd = new FormData(); for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  try { await sendMessage(fd); return "none"; } catch (e) { return String((e as { digest?: string }).digest ?? e); }
}
const ok = { name: "Test Person", email: "contact-check@example.com", phone: "+91 98765 43210", reason: "Website feedback", subject: "Checking", message: "This is a test message." };

(async () => {
  process.env.RECAPTCHA_SITE_KEY = ""; // the spam check has its own check: comments-check.ts
  await db.contactMessage.deleteMany({ where: { email: ok.email } });
  assert.match(await post(ok), /sent=1/); assert.equal(await db.contactMessage.count({ where: { email: ok.email } }), 1);
  assert.match(await post({ ...ok, email: "not-an-email" }), /error=invalid/);
  assert.match(await post({ ...ok, reason: "Made up" }), /error=invalid/);
  assert.match(await post({ ...ok, website: "http://spam" }), /sent=1/); assert.equal(await db.contactMessage.count({ where: { email: ok.email } }), 1, "bot field must not store");
  for (let i = 0; i < 4; i++) await post(ok);
  assert.match(await post(ok), /error=limit/); assert.equal(await db.contactMessage.count({ where: { email: ok.email } }), 5);
  await db.contactMessage.deleteMany({ where: { email: ok.email } });
  console.log("contact-check: all passed");
})().finally(() => db.$disconnect());
