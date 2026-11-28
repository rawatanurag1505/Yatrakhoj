// Self-check for the Sales CRM (CRM-01/02/04/07/09). Run: npx tsx --env-file=.env scripts/crm-check.ts
import assert from "node:assert/strict";
import type { User } from "@prisma/client";
import { cleanMobile, endOfTodayIst, importRows, istInput, mine, parseCsv } from "../lib/crm";
import { db } from "../lib/db";
import { activate, createPayment } from "../lib/payments";

assert.deepEqual(parseCsv('name,contact\n"Hotel X, Chopta","Ram ""Bhai"" Negi"\r\n\nA,B'), [["name", "contact"], ["Hotel X, Chopta", 'Ram "Bhai" Negi'], ["A", "B"]]);
assert.equal(cleanMobile("+91 98765-43210"), "9876543210");
assert.equal(cleanMobile("12345"), null);
assert.equal(istInput("2026-11-28T09:30")?.toISOString(), "2026-11-28T04:00:00.000Z", "follow-ups are IST");
assert.equal(endOfTodayIst(Date.parse("2026-11-27T19:00:00Z")).toISOString(), "2026-11-28T18:29:59.999Z", "after 18:30 UTC it is already tomorrow in IST");

async function main() {
  const tag = Date.now().toString().slice(-6);
  const [a, b] = await Promise.all(["71", "72"].map((p) => db.user.create({ data: { mobile: `${p}${tag}00`, name: `check-${p}`, isSales: true } })));
  const biz = await db.business.findFirstOrThrow({ where: { status: "approved", plan: "free" } }); // a free listing can always buy Starter
  try {
    // CRM-09: quoted names, bad rows by line number, duplicates in the file, in the CRM and among listings
    const csv = `name,contact,mobile,category,destination\n"Shivalik Stay, Chopta",Ram,98${tag}01,Homestays,chopta\nTwice,X,98${tag}01,Hotels,Chopta\nBad,X,123,Hotels,Chopta\nListed,X,${biz.whatsapp.slice(2)},Hotels,Chopta\nNowhere,X,98${tag}02,Hotels,Goa`;
    const r = await importRows(csv, async () => a.id);
    assert.equal(r.added, 1);
    assert.deepEqual(r.skipped.map((s) => s.split(":")[0]), ["line 3", "line 4", "line 5", "line 6"]);
    assert.match(r.skipped[2], /already listed/);
    assert.equal((await importRows(`X,Y,98${tag}01,Hotels,Chopta`, async () => a.id)).skipped.length, 1, "second import sees the CRM copy");

    // visibility: an executive can't load another's prospect; admins see all
    const p = await db.prospect.findFirstOrThrow({ where: { mobile: `98${tag}01` } });
    assert.equal(p.name, "Shivalik Stay, Chopta");
    assert.ok(await db.prospect.findFirst({ where: { id: p.id, ...mine(a) } }));
    assert.equal(await db.prospect.findFirst({ where: { id: p.id, ...mine(b) } }), null);
    assert.ok(await db.prospect.findFirst({ where: { id: p.id, ...mine({ isAdmin: true } as User) } }));

    // CRM-02: activation moves the linked prospect to Paid and clears its follow-up
    await db.prospect.update({ where: { id: p.id }, data: { businessId: biz.id, stage: "payment_pending", followUpAt: new Date() } });
    const pay = await createPayment(biz.id, "starter", "cash", a.id, null, { reference: "chk" + tag });
    if (!("payment" in pay) || !pay.payment) throw new Error("payment not created");
    const payId = pay.payment.id;
    await activate(payId, { approvedById: a.id });
    const after = await db.prospect.findUniqueOrThrow({ where: { id: p.id } });
    assert.deepEqual([after.stage, after.followUpAt], ["paid", null]);
    await db.invoice.deleteMany({ where: { paymentId: payId } });
    await db.payment.delete({ where: { id: payId } });
  } finally {
    await db.business.update({ where: { id: biz.id }, data: { plan: biz.plan, planExpiresAt: biz.planExpiresAt, remindersSent: biz.remindersSent } });
    await db.prospect.deleteMany({ where: { mobile: { startsWith: `98${tag}` } } });
    await db.user.deleteMany({ where: { id: { in: [a.id, b.id] } } });
  }
}
main().then(() => console.log("crm-check: all passed")).finally(() => db.$disconnect());
