// Self-check for lib/media.ts (photos and videos, shared by the dashboard and /api/v1/me/businesses/<id>/...).
// Throwaway users; the business is borrowed and restored. Run: npx tsx --env-file=.env scripts/media-check.ts
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { db } from "../lib/db";
import { addPhotos, addVideoFile, addVideoLink, makeCover, mediaOf, removePhoto, removeVideo } from "../lib/media";
import { PHOTO_LIMIT, UPLOAD_DIR } from "../lib/photos";
import { INCOMING, VIDEO_LIMIT } from "../lib/videos";

const TAG = Date.now().toString().slice(-8);
const jpeg = async (w = 1000, h = 800) => new File([new Uint8Array(await sharp({ create: { width: w, height: h, channels: 3, background: "#468" } }).jpeg().toBuffer())], "p.jpg", { type: "image/jpeg" });

async function main() {
  const [owner, staff, other] = await Promise.all(["76", "77", "78"].map((p) => db.user.create({ data: { mobile: `${p}${TAG}` } })));
  const b = await db.business.findFirstOrThrow({ where: { status: "approved" }, include: { photos: true, videos: true } });
  const was = { ownerId: b.ownerId, plan: b.plan };
  await db.business.update({ where: { id: b.id }, data: { ownerId: owner.id, plan: "free" } });
  await db.photo.deleteMany({ where: { businessId: b.id } }); await db.video.deleteMany({ where: { businessId: b.id } });
  const files: string[] = [];
  try {
    // photos: bad files and strangers are refused; the free plan stops at its limit
    const bad = await addPhotos(owner, b.id, [new File(["not an image"], "x.jpg")]);
    assert.equal(bad.ok, false); assert.match(bad.message, /x\.jpg/);
    const small = await addPhotos(owner, b.id, [await jpeg(300, 200)]);
    assert.match(small.message, /800 px/);
    assert.equal((await addPhotos(other, b.id, [await jpeg()])).notFound, true, "a stranger");
    await db.businessStaff.create({ data: { businessId: b.id, userId: staff.id, perms: "reviews" } });
    assert.equal((await addPhotos(staff, b.id, [await jpeg()])).notFound, true, "staff without the photos permission");
    assert.equal((await addPhotos(owner, b.id, [])).ok, false, "nothing chosen");
    const limit = PHOTO_LIMIT.free;
    assert.equal((await addPhotos(owner, b.id, Array.from({ length: limit + 1 }, () => new File([""], "q.jpg")))).ok, false, "over the limit");
    assert.equal(await db.photo.count({ where: { businessId: b.id } }), 0, "nothing saved by the refusals");
    assert.equal((await addPhotos(owner, b.id, [await jpeg(), await jpeg(1200, 900)], "  A view ")).ok, true);
    let m = (await mediaOf(owner, b.id))!;
    assert.equal(m.photos.length, 2); assert.equal(m.photos[0].alt, "A view"); assert.deepEqual(m.photos.map((p) => p.position), [0, 1]);
    for (const p of m.photos) { assert.ok(existsSync(path.join(UPLOAD_DIR, `${p.file}.webp`))); files.push(p.file); }
    assert.equal((await addPhotos(owner, b.id, [await jpeg(), await jpeg()])).ok, false, "2 + 2 is over the free limit of 3");

    // cover and delete
    const [first, second] = m.photos;
    assert.equal((await makeCover(owner, b.id, 999999)).ok, false, "not this business's photo");
    assert.ok((await makeCover(owner, b.id, second.id)).ok);
    m = (await mediaOf(owner, b.id))!;
    assert.deepEqual(m.photos.map((p) => p.id), [second.id, first.id]);
    assert.equal((await removePhoto(other, b.id, first.id)).notFound, true);
    assert.ok((await removePhoto(owner, b.id, first.id)).ok);
    assert.equal(existsSync(path.join(UPLOAD_DIR, `${first.file}.webp`)), false, "files are deleted too");

    // videos: links are parsed; uploads must be MP4 and are queued for the worker; the free plan allows one
    assert.match((await addVideoLink(owner, b.id, "https://example.com/x")).message, /YouTube/);
    assert.ok((await addVideoLink(owner, b.id, "https://www.youtube.com/watch?v=dQw4w9WgXcQ", " Demo ")).ok);
    const v = (await mediaOf(owner, b.id))!.videos;
    assert.equal(v.length, 1); assert.equal(v[0].kind, "youtube"); assert.equal(v[0].ref, "dQw4w9WgXcQ"); assert.equal(v[0].title, "Demo");
    assert.match((await addVideoLink(owner, b.id, "https://youtu.be/dQw4w9WgXcQ")).message, new RegExp(`${VIDEO_LIMIT.free} video`));
    assert.ok((await removeVideo(owner, b.id, v[0].id)).ok);
    assert.match((await addVideoFile(owner, b.id, new File(["hello world"], "v.mp4"))).message, /MP4/);
    assert.match((await addVideoFile(owner, b.id, new File([], "v.mp4"))).message, /Choose/);
    const mp4 = new File([Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(20)])], "v.mp4");
    assert.ok((await addVideoFile(owner, b.id, mp4, "Clip")).ok);
    const up = (await mediaOf(owner, b.id))!.videos[0];
    assert.equal(up.status, "queued"); assert.equal(up.kind, "upload");
    assert.ok(existsSync(path.join(INCOMING, up.ref)), "the original waits for the worker");
    assert.equal((await removeVideo(other, b.id, up.id)).notFound, true);
    assert.ok((await removeVideo(owner, b.id, up.id)).ok);
    assert.equal(existsSync(path.join(INCOMING, up.ref)), false, "deleting removes the queued file");
  } finally {
    for (const p of await db.photo.findMany({ where: { businessId: b.id } })) files.push(p.file);
    const { deletePhotoFiles } = await import("../lib/photos");
    await Promise.all(files.map(deletePhotoFiles));
    await db.photo.deleteMany({ where: { businessId: b.id } });
    await db.video.deleteMany({ where: { businessId: b.id } });
    for (const p of b.photos) await db.photo.create({ data: { businessId: b.id, file: p.file, alt: p.alt, position: p.position } });
    for (const v of b.videos) await db.video.create({ data: { businessId: b.id, kind: v.kind, ref: v.ref, title: v.title, status: v.status } });
    await db.businessStaff.deleteMany({ where: { businessId: b.id, userId: staff.id } });
    await db.business.update({ where: { id: b.id }, data: was });
    await db.user.deleteMany({ where: { id: { in: [owner.id, staff.id, other.id] } } });
    await db.$disconnect();
  }
  console.log("media-check ok");
}
main();
