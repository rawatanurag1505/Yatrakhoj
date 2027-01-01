// Creates or updates a site admin who signs in with email + password. The password is typed here (hidden), so it never lands in a shell history or a chat.
// Run on the server: cd ~/yatrakhoj/current && npx tsx --env-file=.env scripts/set-admin.ts admin@yatrakhoj.com
import readline from "node:readline";
import { db } from "../lib/db";
import { hashPassword } from "../lib/auth";
import { loginProblem } from "../lib/account";

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
let muted = false;
const w = (rl as unknown as { _writeToOutput: (s: string) => void });
const write = w._writeToOutput.bind(rl);
w._writeToOutput = (s) => write(muted ? "" : s);
const ask = (q: string, hidden = false) => new Promise<string>((res) => { process.stdout.write(q); muted = hidden; rl.question("", (a) => { muted = false; if (hidden) process.stdout.write("\n"); res(a.trim()); }); });

(async () => {
  const email = (process.argv[2] ?? "").trim().toLowerCase();
  const fail = (m: string) => { console.error(m); process.exit(1); };
  if (!email) fail("Usage: tsx scripts/set-admin.ts <email>");
  const mobile = await ask("Mobile number for this admin (10 digits, used for sign-in codes once SMS is on): ");
  if (!/^\d{10}$/.test(mobile)) fail("Mobile must be 10 digits.");
  const pw = await ask("Password (8+ characters, hidden): ", true);
  const problem = loginProblem(email, pw);
  if (problem) fail(problem);
  if (pw !== (await ask("Repeat password: ", true))) fail("The two passwords differ.");
  const other = await db.user.findFirst({ where: { email, NOT: { mobile } } });
  if (other) fail("That email already belongs to another account.");
  const data = { email, emailVerifiedAt: new Date(), isAdmin: true, blocked: false, passwordHash: hashPassword(pw) };
  const u = await db.user.upsert({ where: { mobile }, update: data, create: { mobile, name: "Admin", ...data } });
  await db.session.deleteMany({ where: { userId: u.id } }); // whoever was signed in on this number before is out
  console.log(`Done: ${email} is a site admin (account ${u.id}). Sign in at /login with email and password.`);
  rl.close(); await db.$disconnect();
})();
