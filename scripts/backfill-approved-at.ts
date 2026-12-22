// RANK-01: one-off backfill for listings approved before approvedAt existed. Existing approved listings are treated as
// approved when they were created, so they age out of the new-listing window instead of getting a fresh boost.
// Run: npx tsx --env-file=.env scripts/backfill-approved-at.ts
import { db } from "../lib/db";

async function main() {
  const rows = await db.business.findMany({ where: { status: "approved", approvedAt: null }, select: { id: true, createdAt: true } });
  for (const b of rows) await db.business.update({ where: { id: b.id }, data: { approvedAt: b.createdAt } });
  console.log(`backfill-approved-at: ${rows.length} listing(s) updated`);
}

main().finally(() => db.$disconnect());
