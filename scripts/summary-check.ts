// Self-check for the weekly email summary (ANL-07): who gets it, when, once only, and that the confirm link can't be forged.
// Uses the dev DB: a throwaway owner and Premium listing, removed at the end. Never calls Resend (no RESEND_API_KEY here).
// Run: npx tsx --env-file=.env scripts/summary-check.ts
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { confirmLink, confirmOk } from "../lib/email";
import { isMonday, summaryText, weeklySummary } from "../lib/summary";

const TAG = Date.now().toString().slice(-8), M = `72${TAG}`;
const monday = new Date("2026-12-07T04:00:00Z"), tuesday = new Date("2026-12-08T04:00:00Z"); // 09:30 IST
const sent = () => db.notification.count({ where: { mobile: M, channel: "email", status: "sent" } });

async function main() {
  process.env.AUTH_SECRET ||= "test-secret";
  delete process.env.RESEND_API_KEY; // dev mode: the email is only logged
  assert.ok(isMonday(monday) && !isMonday(tuesday));
  assert.ok(isMonday(new Date("2026-12-06T19:00:00Z")), "Sunday 19:00 UTC is already Monday 00:30 in India");

  const src = await db.business.findFirstOrThrow();
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _id, slug, claimToken, ownerId, referralCode, autoRenewSubId, ...rest } = src;
  const u = await db.user.create({ data: { mobile: M, email: `owner${TAG}@example.com` } });
  const b = await db.business.create({ data: { ...rest, ownerId: u.id, slug: `summary-check-${TAG}`, plan: "premium", planExpiresAt: new Date(monday.getTime() + 90 * 86400_000), remindersSent: "" } });
  try {
    // the confirmation link works for that user and address only
    const t = new URL(confirmLink(u.id, u.email!)).searchParams.get("t")!;
    assert.ok(confirmOk(u.id, u.email!, t));
    assert.ok(!confirmOk(u.id, "other@example.com", t) && !confirmOk(u.id + 1, u.email!, t) && !confirmOk(u.id, u.email!, "x".repeat(32)) && !confirmOk(u.id, u.email!, ""));

    // not opted in, not confirmed, not Monday: nothing is sent
    await weeklySummary(monday);
    assert.equal(await sent(), 0, "no opt-in");
    await db.optIn.create({ data: { mobile: M, channel: "email", purpose: "summary", source: "dashboard" } });
    await weeklySummary(monday);
    assert.equal(await sent(), 0, "email not confirmed");
    await db.user.update({ where: { id: u.id }, data: { emailVerifiedAt: new Date() } });
    await weeklySummary(tuesday);
    assert.equal(await sent(), 0, "only on Mondays");

    // Monday: one email; running the job again the same day sends nothing more
    assert.ok((await weeklySummary(monday)).some((l) => l === `summary sent business:${b.id}`));
    assert.equal(await sent(), 1);
    await weeklySummary(monday);
    assert.equal(await sent(), 1, "same day, same key");
    assert.equal(await sent(), await db.notification.count({ where: { mobile: M, dedupe: { startsWith: `summary:${b.id}:` } } }));

    // a downgraded listing stops getting it
    await db.business.update({ where: { id: b.id }, data: { plan: "starter" } });
    assert.ok(!(await weeklySummary(new Date(monday.getTime() + 7 * 86400_000))).length);

    // the text carries the numbers and the two links
    const e = await summaryText({ id: b.id, categoryId: b.categoryId, destinationId: b.destinationId, name: "Test Stay" });
    assert.match(e.subject, /Test Stay/);
    assert.match(e.text, /Profile views: \d+ \(/);
    assert.ok(!e.text.includes("How you compare"), "no qualifying peers: no comparison is shown");
    assert.ok(e.text.includes(`/dashboard/${b.id}#analytics`) && e.text.includes("/dashboard/notifications"));
    console.log("summary-check: all passed");
  } finally {
    await db.notification.deleteMany({ where: { mobile: M } });
    await db.optIn.deleteMany({ where: { mobile: M } });
    await db.business.delete({ where: { id: b.id } });
    await db.user.delete({ where: { id: u.id } });
  }
}
main().finally(() => db.$disconnect());
