// Self-check for the low-priority security audit fixes that run outside a web request.
// Run: npx tsx --env-file=.env scripts/low-check.ts
import assert from "node:assert/strict";
import nextConfig from "../next.config";
import { config } from "../middleware";
import type { User } from "@prisma/client";
import { clickAllowed, ipBucket, passwordAllowed } from "../lib/limit";
import { mayLink } from "../lib/crm";
import { db } from "../lib/db";
import { safeNext } from "../lib/session";
import { isPushService } from "../lib/push";
import { businessFromForm } from "../lib/business";
import { cappedForm } from "../lib/videos";
import { POST as consent } from "../app/api/consent/route";
import { POST as enquiry } from "../app/api/enquiries/route";

async function main() {
  for (const n of ["/", "/dashboard/3?s=media#videos", "/search?q=a%20b"]) assert.equal(safeNext(n), n);
  for (const n of ["//evil.example", "/\t/evil.example", "/\n/evil.example", "/\\evil.example", "https://evil.example", "/ /x", 5]) assert.equal(safeNext(n), "/", JSON.stringify(n));

  for (const u of ["https://fcm.googleapis.com/fcm/send/a", "https://updates.push.services.mozilla.com/wpush/v2/a", "https://web.push.apple.com/a", "https://wns2-sg2p.notify.windows.com/w/?token=a"])
    assert.ok(isPushService(u), u);
  for (const u of ["https://localhost/a", "https://evilpush.apple.com.example/a", "https://xpush.apple.com/a", "ftp://fcm.googleapis.com/a", "nonsense"]) assert.ok(!isPushService(u), u);

  // a plain cross-site form can't send this content type
  const form = await consent(new Request("http://x/api/consent", { method: "POST", headers: { "content-type": "text/plain" }, body: '{"choice":"yes"}' }));
  assert.equal(form.status, 415);

  const send = async (details: Record<string, string>) => (await enquiry(new Request("http://x/api/enquiries", { method: "POST", body: JSON.stringify({ businessId: 0, name: "T", mobile: "9000000000", details }) }))).status;
  assert.equal(await send(Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`k${i}`, "v"]))), 400);
  assert.equal(await send({ ["k".repeat(41)]: "v" }), 400);
  assert.equal(await send({ dates: "June" }), 404, "a normal body gets as far as looking for the business");

  const dest = await db.destination.findFirstOrThrow({ where: { published: true } }), cat = await db.category.findFirstOrThrow({ where: { active: true } });
  const fd = new FormData();
  for (const [k, v] of Object.entries({ name: "n".repeat(101), destination: String(dest.id), category: String(cat.id), address: "x", whatsapp: "9000000000", description: "d".repeat(60) })) fd.set(k, v);
  assert.match(String(await businessFromForm(fd)), /to 100/);

  // an upload with no declared length is still stopped at the cap
  const upload = (bytes: number) => { const f = new FormData(); f.set("video", new File([new Uint8Array(bytes)], "a.mp4")); return new Request("http://x", { method: "POST", body: f }); };
  assert.equal((await cappedForm(upload(1000), 10_000))?.get("video") instanceof File, true);
  assert.equal(await cappedForm(upload(20_000), 10_000), null);

  for (const [ip, want] of [["203.0.113.7", "203.0.113.7"], ["::ffff:203.0.113.7", "203.0.113.7"], ["2001:db8:1:2:aaaa::1", "2001:db8:1:2"], ["2001:0DB8:0001:0002::9", "2001:db8:1:2"], ["2001:db8::1", "2001:db8:0:0"], ["::1", "0:0:0:0"], ["", ""]])
    assert.equal(ipBucket(ip), want, ip);

  const tag = Date.now().toString(36), a = `a-${tag}`, b = `b-${tag}`, email = `${tag}@example.com`;
  for (let i = 0; i < 10; i++) assert.ok(await passwordAllowed(a, email));
  assert.equal(await passwordAllowed(a, email), false, "11th try from one address");
  assert.ok(await passwordAllowed(b, email), "the owner can still sign in from elsewhere");

  for (let i = 0; i < 5; i++) assert.ok(await clickAllowed(a, "call_click", 1));
  assert.equal(await clickAllowed(a, "call_click", 1), false);
  assert.ok(await clickAllowed(a, "call_click", 2));
  assert.ok(await clickAllowed(a, "profile_view", 1));

  const exec = { id: 7, isAdmin: false } as User;
  assert.ok(mayLink(exec, { createdById: 7 }));
  assert.equal(mayLink(exec, { createdById: 8 }), false);
  assert.equal(mayLink(exec, { createdById: null }), false, "self-registered");
  assert.ok(mayLink({ id: 1, isAdmin: true } as User, { createdById: 8 }));

  // uploads: middleware must not sit in front of the video route, nor cut photo uploads short
  const skipped = (path: string) => !new RegExp(`^${config.matcher[0]}$`).test(path);
  assert.ok(skipped("/dashboard/3/video"));
  for (const path of ["/", "/dashboard/3", "/business/x", "/dashboard/3/videos"]) assert.ok(!skipped(path), path);
  assert.equal(nextConfig.experimental!.middlewareClientMaxBodySize, nextConfig.experimental!.serverActions!.bodySizeLimit);
  const headers = await nextConfig.headers!();
  assert.ok(headers[0].headers.some((h) => h.key === "X-Content-Type-Options"));

  console.log("low-check: all passed");
}
main().finally(() => db.$disconnect());
