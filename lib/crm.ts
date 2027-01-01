import type { Prisma, User } from "@prisma/client";
import { istDay } from "./analytics";
import { db } from "./db";
import { istDate } from "./ist";

// CRM-02 pipeline. "paid" is set by payment activation only; "lost" keeps a reason for CRM-10.
export const STAGES = [["lead", "Lead"], ["contacted", "Contacted"], ["demo", "Demo"], ["interested", "Interested"], ["payment_pending", "Payment pending"], ["paid", "Paid"], ["lost", "Lost"]] as const;
export type Stage = (typeof STAGES)[number][0];
export const STAGE_LABEL = Object.fromEntries(STAGES) as Record<Stage, string>;
export const MOVABLE = new Set<string>(STAGES.map(([k]) => k).filter((k) => k !== "paid")); // what a person may choose
export const OPEN = ["lead", "contacted", "demo", "interested", "payment_pending"];
export const OFFLINE = ["cash", "bank", "upi"];
export const SOURCES = ["field", "referral", "inbound", "walk-in", "import"];

// Business rule: an executive sees only their own prospects. ponytail: admins act as the managers; per-user "team visibility" when there are team leads
export const mine = (u: User): Prisma.ProspectWhereInput => (u.isAdmin ? {} : { assignedToId: u.id });

export const cleanMobile = (s: string) => { const d = s.replace(/\D/g, ""); return d.length >= 10 ? d.slice(-10) : null; };

// Same person already a prospect or already a listing? (mobile = WhatsApp number on listings)
export async function duplicate(mobile: string) {
  const [p, b] = await Promise.all([db.prospect.findFirst({ where: { mobile } }), db.business.findFirst({ where: { whatsapp: "91" + mobile } })]);
  return p ? `already a prospect (${p.name})` : b ? `already listed (${b.name})` : null;
}

// Linking a prospect to a listing shows its claim link and payments: an executive may only link one they created.
export const mayLink = (u: User, b: { createdById: number | null }) => u.isAdmin || b.createdById === u.id;

// CRM-08. ponytail: least-loaded sales executive instead of strict round-robin or destination rules
export async function nextExecutive() {
  const execs = await db.user.findMany({ where: { isSales: true, blocked: false }, select: { id: true, _count: { select: { prospects: { where: { stage: { in: OPEN } } } } } } });
  return execs.sort((a, b) => a._count.prospects - b._count.prospects || a.id - b.id)[0]?.id ?? null;
}

// Follow-ups are entered and shown in IST whatever the server's zone
export const istInput = (v: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? new Date(`${v}:00+05:30`) : null);
export const istLocal = (d: Date) => istDate(d).toISOString().slice(0, 16); // value for <input type="datetime-local">, in IST
export const endOfTodayIst = (now = Date.now()) => new Date(`${istDay(now)}T23:59:59.999+05:30`);
export const fmtIst = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// CSV with quoted fields ("Hotel X, Chopta" and "" escapes). Returns rows of cells.
export function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some(Boolean));
}

// CRM-09: name, contact, mobile, category, destination[, source]. Header row optional. Category/destination by name or slug.
export async function importRows(text: string, assign: () => Promise<number | null>) {
  const [cats, dests] = await Promise.all([db.category.findMany(), db.destination.findMany()]);
  const find = <T extends { name: string; slug: string }>(list: T[], v: string) => list.find((x) => [x.name, x.slug].some((k) => k.toLowerCase() === v.toLowerCase()));
  const rows = parseCsv(text), seen = new Set<string>(), skipped: string[] = [];
  let added = 0;
  for (const [n, r] of rows.entries()) {
    const line = n + 1;
    if (n === 0 && /^name$/i.test(r[0])) continue;
    const [name, contact, mob, cat, dest, source] = r, mobile = cleanMobile(mob ?? ""), c = cat && find(cats, cat), d = dest && find(dests, dest);
    if (!name || !mobile || !c || !d) { skipped.push(`line ${line}: ${!name ? "no name" : !mobile ? "bad mobile" : !c ? `unknown category "${cat ?? ""}"` : `unknown destination "${dest ?? ""}"`}`); continue; }
    const dup = seen.has(mobile) ? "repeated in this file" : await duplicate(mobile);
    if (dup) { skipped.push(`line ${line}: ${name} ${dup}`); continue; }
    seen.add(mobile);
    await db.prospect.create({ data: { name: name.slice(0, 80), contact: (contact || name).slice(0, 80), mobile, categoryId: c.id, destinationId: d.id,
      source: SOURCES.includes(source?.toLowerCase()) ? source.toLowerCase() : "import", assignedToId: await assign() } });
    added++;
  }
  return { added, skipped };
}
