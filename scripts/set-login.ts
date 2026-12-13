// Gives an existing account its email, so it can log in while SMS codes are off. The password it already has stays as it is.
// Run: npx tsx --env-file=.env scripts/set-login.ts <mobile> <email>
import { db } from "../lib/db";

async function main() {
  const [mobile, email] = process.argv.slice(2);
  if (!mobile || !email?.includes("@")) throw new Error("Usage: scripts/set-login.ts <mobile> <email>");
  const u = await db.user.findUnique({ where: { mobile } });
  if (!u?.passwordHash) throw new Error("No account with a password for that number. Admins get one from `npx prisma db seed`.");
  await db.user.update({ where: { id: u.id }, data: { email: email.trim().toLowerCase(), emailVerifiedAt: new Date() } });
  console.log("Done. Log in with that email and the account's password.");
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => db.$disconnect());
