// RBAC-02: custom admin roles. Run: npx tsx scripts/roles-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { checkPassword } from "../lib/auth";
import { areasFromForm, assignRole, canAccess, landing, roleAreas } from "../lib/roles";

(async () => {
  assert.deepEqual(roleAreas("approvals,bogus,payments"), ["approvals", "payments"]);
  assert.deepEqual(roleAreas("ranking,analytics,bogus"), ["ranking", "analytics"], "ranking and analytics are assignable areas");
  assert.deepEqual(roleAreas("posts,pages,bogus"), ["posts", "pages"], "pages is an assignable area");
  assert.equal(areasFromForm(["posts", "evil", "posts"]), "posts", "unknown areas and duplicates are dropped");
  const admin = { isAdmin: true }, none = { isAdmin: false }, role = { isAdmin: false, adminRole: { areas: "approvals,messages" } };
  assert.ok(canAccess(admin, "super") && canAccess(admin, "payments"));
  assert.ok(!canAccess(none, "any"), "a normal user has no admin access");
  assert.ok(canAccess(role, "any") && canAccess(role, "approvals") && canAccess(role, "messages"));
  assert.ok(!canAccess(role, "payments"), "areas outside the role are closed");
  assert.ok(!canAccess(role, "super"), "a role can never reach super-only pages");
  assert.ok(!canAccess({ isAdmin: false, adminRole: { areas: "nonsense" } }, "any"), "unknown areas grant nothing");
  assert.equal(landing(role), "/admin/approvals");

  // assigning needs a password the first time, refuses super admins, and removing the role keeps the user
  const [a, b] = [await db.user.create({ data: { mobile: "9100000001" } }), await db.user.create({ data: { mobile: "9100000002", isAdmin: true } })];
  const r = await db.adminRole.create({ data: { name: "roles-check", areas: "posts" } });
  try {
    assert.ok(await assignRole(a.id, r.id, "short"), "password required");
    assert.equal(await assignRole(a.id, r.id, "a-long-password"), null);
    const u = await db.user.findUniqueOrThrow({ where: { id: a.id } });
    assert.ok(u.adminRoleId === r.id && checkPassword("a-long-password", u.passwordHash));
    assert.equal(await assignRole(a.id, r.id, ""), null, "later changes keep the existing password");
    assert.ok(await assignRole(b.id, r.id, "a-long-password"), "super admins aren't given roles");
    assert.ok(await assignRole(a.id, 999999, "a-long-password"), "unknown role");
    assert.equal(await assignRole(a.id, null, ""), null);
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: a.id } })).adminRoleId, null);
    await assignRole(a.id, r.id, "");
    await db.adminRole.delete({ where: { id: r.id } });
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: a.id } })).adminRoleId, null, "deleting a role removes it from people");
  } finally {
    await db.adminRole.deleteMany({ where: { name: "roles-check" } });
    await db.user.deleteMany({ where: { id: { in: [a.id, b.id] } } });
  }
  console.log("roles-check ok");
})();
