// Password reset by email: who gets a link, what a link can do, and that it works once.
// npx tsx --env-file=.env scripts/password-reset-check.ts   (use a test database; needs no RESEND_API_KEY)
import assert from "node:assert/strict";
import { accountForReset, emailLogin, requestReset, resetPassword } from "../lib/account";
import { digest, hashPassword } from "../lib/auth";
import { db } from "../lib/db";
import { confirmLink, resetToken } from "../lib/email";

const T = Date.now().toString().slice(-7), email = `reset-${T}@example.com`;

async function main() {
  assert.ok(!process.env.RESEND_API_KEY, "this check must not send real mail");
  const make = (n: number, o: Record<string, unknown> = {}) => db.user.create({ data: { mobile: `9${n}${T}`.padEnd(10, "0"), email, emailVerifiedAt: new Date(), passwordHash: hashPassword("old-password"), ...o } });
  const users = [await make(10)];
  const sent: string[] = [], log = console.log;
  const mails = async (to: string) => { sent.length = 0; console.log = (s: string) => { sent.push(s); }; try { await requestReset(to); } finally { console.log = log; } return sent; };
  try {
    const u = users[0];
    users.push(await make(11, { isAdmin: true }), await make(12, { blocked: true }), await make(13, { emailVerifiedAt: null }), await make(14, { passwordHash: null }), await make(15, { isSales: true }));
    const refused = users.slice(1);

    assert.deepEqual(await mails(`nobody-${T}@example.com`), []);
    assert.deepEqual(await mails("not an email"), []);
    const [mail] = await mails(` ${email.toUpperCase()} `);
    const tokens = [...mail.matchAll(/\/login\/reset\/open\?t=([\w.]+)/g)].map((m) => m[1]);
    assert.equal(tokens.length, 1, "only the one ordinary account gets a link");
    const token = tokens[0];
    assert.equal((await accountForReset(token))?.id, u.id);

    // team, blocked, unconfirmed and password-less accounts are refused even with a correctly signed token
    for (const r of refused) assert.equal(await accountForReset(resetToken(r)), null, r.mobile);

    for (const bad of ["", "x", token.slice(0, -1) + (token.endsWith("0") ? "1" : "0"), `${refused[0].id}.${token.split(".").slice(1).join(".")}`, resetToken(u, Date.now() - 3601_000), new URL(confirmLink(u.id, email)).searchParams.get("t")!, `${u.id}.${Date.now() + 1e6}.${new URL(confirmLink(u.id, email)).searchParams.get("t")}`])
      assert.equal(await resetPassword(bad, "new-password"), "expired", bad);

    // changing the address kills the link
    await db.user.update({ where: { id: u.id }, data: { email: `other-${T}@example.com` } });
    assert.equal(await accountForReset(token), null);
    await db.user.update({ where: { id: u.id }, data: { email } });

    await db.session.create({ data: { id: `reset-check-${T}`, userId: u.id, expiresAt: new Date(Date.now() + 1e6) } });
    await db.hit.create({ data: { key: `pw:${digest(email)}` } });
    assert.equal(await resetPassword(token, "short"), "short");
    assert.equal(await resetPassword(token, "new-password"), "ok", "a short try must not use the link up");
    assert.equal(await resetPassword(token, "third-password"), "expired", "works once");
    assert.equal(await db.session.count({ where: { userId: u.id } }), 0);
    assert.equal(await db.hit.count({ where: { key: `pw:${digest(email)}` } }), 0);
    assert.notEqual((await emailLogin(email, "old-password"))?.id, u.id); // the others on this address still have it
    assert.equal((await emailLogin(email, "new-password"))?.id, u.id);
    console.log("password-reset-check ok");
  } finally {
    await db.hit.deleteMany({ where: { key: `pw:${digest(email)}` } });
    await db.user.deleteMany({ where: { id: { in: users.map((x) => x.id) } } });
    await db.$disconnect();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
