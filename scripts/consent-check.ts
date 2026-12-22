// Consent report: what each click counts, and that simultaneous clicks don't lose counts. Uses the database:
// npx tsx --env-file=.env scripts/consent-check.ts
import assert from "node:assert/strict";
import { consentEvent, countConsent } from "../lib/consent";
import { db } from "../lib/db";

(async () => {
  const cases = [
    [undefined, "yes", "accepted"], [undefined, "no", "declined"], [undefined, "reset", null],
    ["yes", "yes", null], ["yes", "no", "declined"], ["yes", "reset", "withdrawn"],
    ["no", "yes", "accepted"], ["no", "no", null], ["no", "reset", null],
  ] as const;
  for (const [before, choice, want] of cases) assert.equal(consentEvent(before, choice), want, `${before} -> ${choice}`);

  const day = "1999-01-01"; // long before any real count
  await db.consentCount.deleteMany({ where: { day } });
  try {
    await Promise.all(Array.from({ length: 20 }, () => countConsent("accepted", day)));
    assert.deepEqual(await db.consentCount.findMany({ where: { day } }), [{ day, choice: "accepted", count: 20 }]);
  } finally {
    await db.consentCount.deleteMany({ where: { day } });
    await db.$disconnect();
  }
  console.log("consent-check: all passed");
})();
