// Self-check for video (MEDIA-04/05). Run: npx tsx --env-file=.env scripts/videos-check.ts
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ffmpeg from "ffmpeg-static";
import { UPLOAD_DIR } from "../lib/photos";
import { db } from "../lib/db";
import { claimNext, deleteVideoFiles, embedUrl, INCOMING, looksLikeMp4, MAX_ATTEMPTS, parseLink, parseRange, runJob, saveIncoming, STALE_MS, transcode } from "../lib/videos";

async function main() {
  // links: only the id is kept; anything else is refused
  assert.deepEqual(parseLink("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5"), { kind: "youtube", ref: "dQw4w9WgXcQ" });
  assert.deepEqual(parseLink("https://youtu.be/dQw4w9WgXcQ"), { kind: "youtube", ref: "dQw4w9WgXcQ" });
  assert.deepEqual(parseLink("https://m.youtube.com/shorts/dQw4w9WgXcQ"), { kind: "youtube", ref: "dQw4w9WgXcQ" });
  assert.deepEqual(parseLink("https://www.instagram.com/reel/C1a2B3c4D5e/?igsh=x"), { kind: "instagram", ref: "C1a2B3c4D5e" });
  for (const bad of ["", "javascript:alert(1)", "https://evil.com/watch?v=dQw4w9WgXcQ", "https://youtube.com/playlist?list=PL123",
    "https://youtube.com/watch?v=dQw4w9WgXcQ\"><script>", "https://instagram.com/someuser", "https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ"]) assert.equal(parseLink(bad), null, bad);
  assert.equal(embedUrl("youtube", "dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1");

  // byte ranges
  assert.deepEqual(parseRange("bytes=0-1", 100), { start: 0, end: 1 });
  assert.deepEqual(parseRange("bytes=90-", 100), { start: 90, end: 99 });
  assert.deepEqual(parseRange("bytes=-10", 100), { start: 90, end: 99 });
  assert.deepEqual(parseRange("bytes=50-500", 100), { start: 50, end: 99 });
  for (const bad of ["bytes=100-", "bytes=5-2", "bytes=-", "items=0-1", "bytes=0-1,5-6"]) assert.equal(parseRange(bad, 100), null, bad);

  // transcode: a 1080p iPhone-style MOV with a GPS tag comes out 720p H.264 yuv420p, index first, no location, with a poster
  const src = path.join(tmpdir(), "yk-check-src.mov"), id = "00000000-0000-4000-8000-00000000c0de";
  execFileSync(ffmpeg as string, ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc=duration=1:size=1920x1080:rate=25", "-pix_fmt", "yuv444p", "-c:v", "libx264",
    "-metadata", "location=+30.7352+079.0669/", "-f", "mov", src]);
  assert.ok(readFileSync(src).includes("+30.7352"), "fixture carries a location");
  assert.ok(looksLikeMp4(readFileSync(src)) && !looksLikeMp4(Buffer.from("<html>not a video</html>")));
  try {
    await transcode(src, id);
    const out = readFileSync(path.join(UPLOAD_DIR, `${id}.mp4`));
    assert.ok(!out.includes("+30.7352"), "location removed");
    assert.ok(out.indexOf("moov") < out.indexOf("mdat"), "faststart: index before data");
    // ffmpeg -i with no output prints the stream info to stderr
    const info = spawnSync(ffmpeg as string, ["-hide_banner", "-i", path.join(UPLOAD_DIR, `${id}.mp4`)]).stderr.toString();
    assert.match(info, /h264.*yuv420p.*1280x720/, "720p H.264 yuv420p");
    assert.ok(existsSync(path.join(UPLOAD_DIR, `${id}-poster.webp`)), "poster written");
  } finally {
    await deleteVideoFiles(id);
  }
  // not a video: ffmpeg refuses, so processVideo marks it failed
  const junk = path.join(tmpdir(), "yk-check-junk");
  writeFileSync(junk, Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(64)]));
  await assert.rejects(transcode(junk, id));
  await deleteVideoFiles(id);

  // the queue (scripts/video-worker.ts): claim once, convert, drop the original; stale claims retaken; junk fails after retries
  const b = (await db.business.findFirstOrThrow()).id, ids: number[] = [];
  const queue = async (buf: Buffer) => { const ref = await saveIncoming(buf); const v = await db.video.create({ data: { businessId: b, kind: "upload", ref, title: "chk", status: "queued", createdAt: new Date(0) } }); ids.push(v.id); return v; };
  const row = (id: number) => db.video.findUniqueOrThrow({ where: { id } });
  try {
    const good = await queue(readFileSync(src));
    const c = (await claimNext())!;
    assert.equal(c.id, good.id, "oldest first");
    assert.notEqual((await claimNext())?.id, good.id, "claimed once only");
    assert.equal(await runJob(c), "ready");
    const done = await row(good.id);
    assert.equal(done.status, "ready");
    assert.ok(existsSync(path.join(UPLOAD_DIR, `${done.ref}.mp4`)) && !existsSync(path.join(INCOMING, good.ref)), "converted, original gone");

    // a worker that died mid-job: retaken once the claim is stale, not before
    const crashed = await queue(readFileSync(src));
    await db.video.update({ where: { id: crashed.id }, data: { status: "processing", claimedAt: new Date(), attempts: 1 } });
    assert.notEqual((await claimNext())?.id, crashed.id, "live claim left alone");
    const re = (await claimNext(new Date(Date.now() + STALE_MS + 1000)))!;
    assert.equal(re.id, crashed.id); assert.equal(re.attempts, 2);
    // deleted by the owner while converting: nothing is kept
    await db.video.delete({ where: { id: crashed.id } });
    assert.equal(await runJob(re), "deleted meanwhile");
    assert.ok(!existsSync(path.join(INCOMING, crashed.ref)));

    // not a video: back in the queue until the last attempt, then failed and the original dropped
    const bad = await queue(readFileSync(junk));
    for (let i = 1; i <= MAX_ATTEMPTS; i++) {
      const j = (await claimNext())!;
      assert.equal(j.id, bad.id);
      assert.match(await runJob(j), i < MAX_ATTEMPTS ? /will retry/ : /^failed:/);
    }
    assert.equal((await row(bad.id)).status, "failed");
    assert.ok(!existsSync(path.join(INCOMING, bad.ref)));
  } finally {
    for (const v of await db.video.findMany({ where: { id: { in: ids } } })) await deleteVideoFiles(v.ref);
    await db.video.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
    unlinkSync(src); unlinkSync(junk);
  }
  console.log("videos-check: all passed");
}
main();
