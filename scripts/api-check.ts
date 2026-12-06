// Self-check for the public API shapes and app tokens. Run: npx tsx --env-file=.env scripts/api-check.ts
import assert from "node:assert/strict";
import { businessDto, businessInclude, categoryDto, destinationDto, pageOf } from "../lib/api";
import { db } from "../lib/db";
import { newSession, userFromToken } from "../lib/session";
import { digest } from "../lib/auth";

assert.deepEqual(pageOf(new URLSearchParams("")), { page: 1, limit: 20, skip: 0 });
assert.deepEqual(pageOf(new URLSearchParams("page=3&limit=10")), { page: 3, limit: 10, skip: 20 });
assert.deepEqual(pageOf(new URLSearchParams("page=-4&limit=9999")), { page: 1, limit: 50, skip: 0 });
assert.deepEqual(pageOf(new URLSearchParams("page=x&limit=0")), { page: 1, limit: 20, skip: 0 });

async function main() {
  const b = (await db.business.findFirst({ where: { status: "approved" }, include: businessInclude }))!;
  // plant secrets on the row: none of them may appear anywhere in the output
  const secret = { ownerName: "Secret Owner Name", phone: "+917777700001", whatsapp: "917777700002", claimToken: "secrettoken123" };
  const dto = JSON.stringify(businessDto({ ...b, ...secret } as typeof b));
  for (const v of Object.values(secret)) assert.ok(!dto.includes(v), `leaked ${v}`);
  for (const k of ["ownerName", "phone", "whatsapp", "claimToken", "claimById", "ownerId", "createdById", "plan", "autoRenew", "referralCode"]) assert.ok(!dto.includes(`"${k}"`), `field ${k}`);
  const o = JSON.parse(dto);
  assert.ok(o.slug && o.name && o.category.slug && o.destination.slug && o.url.endsWith(`/business/${b.slug}`) && "location" in o && "price" in o);
  const d = (await db.destination.findFirst({ include: { region: true } }))!;
  assert.ok(!("boundary" in destinationDto(d)));
  assert.equal(categoryDto((await db.category.findFirst())!).group.length > 0, true);

  // tokens: the same session row works as a bearer token; expired, unknown and blocked ones do not
  const u = await db.user.upsert({ where: { mobile: "7000000041" }, update: { blocked: false }, create: { mobile: "7000000041" } });
  try {
    const { token } = await newSession(u.id);
    assert.equal((await userFromToken(token))?.id, u.id);
    assert.equal(await userFromToken(token + "x"), null);
    assert.equal(await userFromToken(""), null);
    await db.session.update({ where: { id: digest(token) }, data: { expiresAt: new Date(Date.now() - 1000) } });
    assert.equal(await userFromToken(token), null, "expired");
    const fresh = await newSession(u.id);
    await db.user.update({ where: { id: u.id }, data: { blocked: true } });
    assert.equal(await userFromToken(fresh.token), null, "blocked");
    // the stored id is a hash: the token itself is never in the database
    assert.equal(await db.session.count({ where: { id: fresh.token } }), 0);
  } finally {
    await db.user.deleteMany({ where: { mobile: "7000000041" } });
    await db.$disconnect();
  }
  console.log("api-check: all passed");
}
main();
