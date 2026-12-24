// Run: npx tsx scripts/drafts-check.ts  (pure checks, no database)
import assert from "node:assert/strict";
import { chosenDay, standInSlug } from "../lib/blog";
import { verbFor } from "../lib/saved";

assert.equal(verbFor(undefined, "Post", "create", {}), "Saved");
assert.equal(verbFor(undefined, "Post", "update", {}), "Updated");
assert.equal(verbFor(undefined, "Author", "delete", {}), "Deleted");
assert.equal(verbFor("Saved", "Business", "update", {}), "Saved", "a create followed by a counter update is still Saved");
assert.equal(verbFor("Updated", "Unit", "create", {}), "Saved");
assert.equal(verbFor("Updated", "UnitRate", "deleteMany", { count: 0 }), "Updated", "nothing removed, nothing to report");
assert.equal(verbFor(undefined, "Business", "updateMany", { count: 0 }), undefined);
assert.equal(verbFor(undefined, "AuditLog", "create", {}), undefined, "bookkeeping is not a save");
assert.equal(verbFor("Updated", "PostRevision", "create", {}), "Updated");
assert.equal(verbFor(undefined, "Post", "findMany", []), undefined);

assert.ok(standInSlug(`draft-${Date.now().toString(36)}abc`));
assert.ok(!standInSlug("draft-guide") && !standInSlug("kedarnath-in-may"));
// publish date: the box starts at today, so today is stored as nothing; any other day is kept
const noon = Date.parse("2026-12-24T12:00:00+05:30");
assert.equal(chosenDay("2026-12-24", noon), null);
assert.equal(chosenDay("", noon), null);
assert.equal(chosenDay("2026-12-31", noon)?.toISOString(), "2026-12-30T18:30:00.000Z");
assert.equal(chosenDay("2026-12-01", noon)?.toISOString(), "2026-11-30T18:30:00.000Z");
console.log("drafts checks passed");
