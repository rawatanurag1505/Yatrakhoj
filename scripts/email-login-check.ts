// Email and password log in: confirmed addresses only; admins keep their own password. Run: npx tsx scripts/email-login-check.ts
import assert from "node:assert/strict";
import { emailLogin, isStaff, setEmailLogin } from "../lib/account";
import { hashPassword } from "../lib/auth";
import { db } from "../lib/db";
import { assignRole } from "../lib/roles";

(async () => {
  const email = "zz-login@example.com";
  const u = await db.user.create({ data: { mobile: "9300000041" } }), admin = await db.user.create({ data: { mobile: "9300000042", isAdmin: true, passwordHash: hashPassword("admin-secret-pw") } });
  const role = await db.adminRole.create({ data: { name: "zz-login-role", areas: "posts" } });
  try {
    assert.ok(!(await setEmailLogin(u, "nope", "long-enough-1")).ok && !(await setEmailLogin(u, email, "short")).ok);
    assert.ok((await setEmailLogin(u, ` ${email.toUpperCase()} `, "long-enough-1")).ok);
    assert.equal(await emailLogin(email, "long-enough-1"), null, "not before the address is confirmed");
    await db.user.update({ where: { id: u.id }, data: { emailVerifiedAt: new Date() } });
    assert.equal((await emailLogin(email, "long-enough-1"))?.id, u.id);
    assert.equal(await emailLogin(email, "wrong-password"), null);
    assert.ok(!(await setEmailLogin(admin, "zz-admin@example.com", "a-new-password")).ok, "needs the current admin password");
    assert.ok((await setEmailLogin(admin, "zz-admin@example.com", "admin-secret-pw")).ok);
    await db.user.update({ where: { id: admin.id }, data: { emailVerifiedAt: new Date() } });
    const back = await emailLogin("zz-admin@example.com", "admin-secret-pw");
    assert.ok(back && isStaff(back), "so the action asks for the mobile code next");
    assert.ok(await assignRole(u.id, role.id, ""), "a self-chosen password can't become the admin one");
    assert.equal(await assignRole(u.id, role.id, "an-admin-password"), null);
    const staff = await emailLogin(email, "an-admin-password");
    assert.ok(staff && isStaff(staff));
    assert.equal(await assignRole(u.id, null, ""), null);
    assert.equal(await emailLogin(email, "an-admin-password"), null, "a revoked role takes its password with it");
  } finally {
    await db.user.deleteMany({ where: { id: { in: [u.id, admin.id] } } });
    await db.adminRole.delete({ where: { id: role.id } });
  }
  console.log("email-login-check ok");
})();
