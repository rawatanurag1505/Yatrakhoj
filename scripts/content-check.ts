// Self-check for review auto-hold (REV-08) and the photo pipeline (MEDIA-02/06). Run: npx tsx --env-file=.env scripts/content-check.ts
import assert from "node:assert/strict";
import { readFile, unlink } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { aspectsFor, holdReason, parseAspects } from "../lib/reviews";
import { processPhoto, UPLOAD_DIR } from "../lib/photos";

const good = "Clean rooms, warm food and the owner helped us arrange a taxi to Chopta early morning.";
assert.equal(holdReason(good, 0), null);
assert.equal(holdReason("Great stay, call me on 98765 43210 for details about the trip ok", 0), "phone number");
assert.equal(holdReason("Book via www.example.com instead, much cheaper than here honestly", 0), "link");
assert.equal(holdReason("Owner is a harami, worst stay ever and rude staff all the time", 0), "profanity");
assert.equal(holdReason("Nice place, good food.", 0), "very short");
assert.equal(holdReason(good, 3), "burst");
// REV-01 sub-ratings: category-specific, whole stars 1-5 only, unknown keys dropped
assert.ok(!aspectsFor("Transport").includes("Cleanliness"), "no cleanliness for taxis");
const form = { aspect_Service: "5", aspect_Cleanliness: "4", aspect_Value: "9", aspect_Hospitality: "2.5", aspect_Evil: "5" } as Record<string, string>;
assert.deepEqual(parseAspects("Transport", (k) => form[k]), { Service: 5 });
assert.deepEqual(parseAspects("Stay", (k) => form[k]), { Service: 5, Cleanliness: 4 });

assert.equal(holdReason("We stayed 2 nights in 2024 and paid 1500 per night, fair price for the view.", 0), null, "short numbers are fine");

async function photos() {
  // GPS-tagged 1200x900 JPEG
  const jpg = await sharp({ create: { width: 1200, height: 900, channels: 3, background: "#4a7" } })
    .withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "30/1 29/1 0/1" } }).jpeg().toBuffer();
  assert.ok((await sharp(jpg).metadata()).exif, "fixture has EXIF");

  const id = await processPhoto(jpg);
  const out = await readFile(path.join(UPLOAD_DIR, `${id}.webp`));
  const meta = await sharp(out).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.exif, undefined, "EXIF/GPS stripped");
  assert.equal((await sharp(await readFile(path.join(UPLOAD_DIR, `${id}-thumb.webp`))).metadata()).width, 480);
  await Promise.all([`${id}.webp`, `${id}-thumb.webp`].map((f) => unlink(path.join(UPLOAD_DIR, f))));

  const small = await sharp({ create: { width: 600, height: 400, channels: 3, background: "#000" } }).png().toBuffer();
  await assert.rejects(processPhoto(small), /800 px/);
  await assert.rejects(processPhoto(Buffer.from("MZ not really an image")), /JPG, PNG or WebP/);
  await assert.rejects(processPhoto(Buffer.alloc(11 * 1024 * 1024)), /10 MB/);
  console.log("content-check: all passed");
}
photos();
