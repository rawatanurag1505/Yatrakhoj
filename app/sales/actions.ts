"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { User } from "@prisma/client";
import { audit, requireSales } from "@/lib/admin";
import { cleanMobile, duplicate, importRows, istInput, mayLink, mine, MOVABLE, nextExecutive, OFFLINE, SOURCES, STAGE_LABEL, type Stage } from "@/lib/crm";
import { db } from "@/lib/db";
import { createPayment, rupees } from "@/lib/payments";
import { processPhoto } from "@/lib/photos";
import { tellAdmins } from "@/lib/settings";

const back = (path: string, msg: string): never => redirect(`${path}${path.includes("?") ? "&" : "?"}msg=${encodeURIComponent(msg)}`);
const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
// Every action re-loads the prospect through the visibility rule, so a forged id does nothing
const load = (u: User, id: number) => db.prospect.findFirst({ where: { id, ...mine(u) }, include: { destination: true, category: true } });
const log = (prospectId: number, userId: number, kind: string, text: string, stage?: string) => db.activity.create({ data: { prospectId, userId, kind, text: text.slice(0, 1000), stage } });

export async function addProspect(fd: FormData) {
  const u = await requireSales(), mobile = cleanMobile(s(fd, "mobile")), name = s(fd, "name").slice(0, 80);
  const [cat, dest] = await Promise.all([db.category.findFirst({ where: { id: Number(fd.get("category")), active: true } }), db.destination.findFirst({ where: { id: Number(fd.get("destination")), published: true } })]);
  if (!name || !mobile || !cat || !dest) back("/sales", "Add a name, a 10-digit mobile, a category and a destination.");
  const dup = await duplicate(mobile!);
  if (dup) back("/sales", `That number is ${dup}.`);
  // executives keep what they add; an admin's new prospect goes to the least-loaded executive unless one is picked
  const assignedToId = u.isAdmin ? Number(fd.get("assign")) || (await nextExecutive()) : u.id;
  const p = await db.prospect.create({ data: { name, contact: s(fd, "contact").slice(0, 80) || name, mobile: mobile!, categoryId: cat!.id, destinationId: dest!.id,
    source: SOURCES.includes(s(fd, "source")) ? s(fd, "source") : "field", assignedToId } });
  await log(p.id, u.id, "created", "Prospect added", "lead");
  redirect(`/sales/p/${p.id}`);
}

export async function importCsv(fd: FormData) {
  const u = await requireSales(), file = fd.get("file");
  const text = file instanceof File && file.size ? await file.text() : s(fd, "csv");
  if (!text || text.length > 500_000) back("/sales", "Choose a CSV file (up to 500 KB) or paste rows.");
  const r = await importRows(text, u.isAdmin ? nextExecutive : async () => u.id);
  await audit(u.id, "prospect.import", "prospects", `${r.added} added, ${r.skipped.length} skipped`);
  back("/sales", `Imported ${r.added}. ${r.skipped.length ? `Skipped ${r.skipped.length}: ${r.skipped.slice(0, 8).join("; ")}${r.skipped.length > 8 ? "…" : ""}` : "Nothing skipped."}`);
}

// Called by the board (drag and drop, or the select on each card) and the record page
export async function moveStage(id: number, stage: string, reason = "") {
  const u = await requireSales(), p = await load(u, id);
  if (!p || !MOVABLE.has(stage) || p.stage === stage || p.stage === "paid") return { error: "Can't move this prospect there." };
  if (stage === "lost" && !reason.trim()) return { error: "Say why it was lost." };
  await db.prospect.update({ where: { id }, data: { stage, lostReason: stage === "lost" ? reason.trim().slice(0, 200) : null, ...(stage === "lost" && { followUpAt: null }) } });
  await log(id, u.id, "stage", `${STAGE_LABEL[p.stage as Stage]} → ${STAGE_LABEL[stage as Stage]}${stage === "lost" ? `: ${reason.trim()}` : ""}`, stage);
  revalidatePath("/sales"); revalidatePath(`/sales/p/${id}`);
  return { ok: true };
}
export async function moveStageForm(fd: FormData) {
  const id = Number(fd.get("id")), r = await moveStage(id, s(fd, "stage"), s(fd, "reason"));
  back(`/sales/p/${id}`, r.error ?? "Stage updated.");
}

export async function logActivity(fd: FormData) {
  const u = await requireSales(), id = Number(fd.get("id")), p = await load(u, id), kind = s(fd, "kind"), text = s(fd, "text");
  if (!p || !["call", "demo", "note"].includes(kind) || !text) back(`/sales/p/${id}`, "Write what happened.");
  await log(id, u.id, kind, text);
  // a logged call on a fresh lead means it has been contacted
  if (p!.stage === "lead" && kind !== "note") { await db.prospect.update({ where: { id }, data: { stage: kind === "demo" ? "demo" : "contacted" } }); await log(id, u.id, "stage", `Lead → ${kind === "demo" ? "Demo" : "Contacted"}`, kind === "demo" ? "demo" : "contacted"); }
  revalidatePath(`/sales/p/${id}`);
  redirect(`/sales/p/${id}`);
}

export async function setFollowUp(fd: FormData) {
  const u = await requireSales(), id = Number(fd.get("id")), p = await load(u, id);
  if (!p) return;
  const at = fd.get("clear") ? null : istInput(s(fd, "at"));
  if (!fd.get("clear") && !at) back(`/sales/p/${id}`, "Pick a date and time for the follow-up.");
  const note = s(fd, "note").slice(0, 200) || null;
  await db.prospect.update({ where: { id }, data: { followUpAt: at, followUpNote: at ? note : null } });
  await log(id, u.id, "followup", at ? `Follow-up set for ${at.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}${note ? `: ${note}` : ""}` : "Follow-up done");
  redirect(`/sales/p/${id}`);
}

export async function updateProspect(fd: FormData) {
  const u = await requireSales(), id = Number(fd.get("id")), p = await load(u, id);
  if (!p) return;
  const mobile = cleanMobile(s(fd, "mobile"));
  if (!mobile) back(`/sales/p/${id}`, "Mobile must have 10 digits.");
  if (mobile !== p.mobile && (await duplicate(mobile!))) back(`/sales/p/${id}`, `That number is ${await duplicate(mobile!)}.`);
  await db.prospect.update({ where: { id }, data: {
    contact: s(fd, "contact").slice(0, 80) || p.contact, mobile: mobile!, source: SOURCES.includes(s(fd, "source")) ? s(fd, "source") : p.source,
    planOffered: s(fd, "planOffered") || null, notes: s(fd, "notes").slice(0, 2000),
  } });
  back(`/sales/p/${id}`, "Saved.");
}

// CRM-08: managers (admins) reassign; the listing's account owner moves with it so payments follow the new executive
export async function reassign(fd: FormData) {
  const u = await requireSales(), id = Number(fd.get("id")), to = await db.user.findFirst({ where: { id: Number(fd.get("to")), isSales: true } });
  if (!u.isAdmin || !to) return;
  const p = await db.prospect.update({ where: { id }, data: { assignedToId: to.id } });
  if (p.businessId) await db.business.update({ where: { id: p.businessId }, data: { createdById: to.id } });
  await log(id, u.id, "assign", `Assigned to ${to.name ?? to.mobile}`);
  await audit(u.id, "prospect.assign", `prospect:${id}`, `to user:${to.id}`);
  back(`/sales/p/${id}`, "Reassigned.");
}

// CRM-07: assign a renewal (any business, including self-registered ones with no executive yet)
export async function assignAccount(fd: FormData) {
  const u = await requireSales(), bid = Number(fd.get("bid")), to = await db.user.findFirst({ where: { id: Number(fd.get("to")), isSales: true } });
  if (!u.isAdmin || !to) return;
  await db.business.update({ where: { id: bid }, data: { createdById: to.id } });
  await db.prospect.updateMany({ where: { businessId: bid }, data: { assignedToId: to.id } });
  await audit(u.id, "account.assign", `business:${bid}`, `to user:${to.id}`);
  revalidatePath("/sales/renewals");
}

// CRM-05: one action from prospect to listing (pending approval, with a claim link for the owner).
// If the number is already listed, the prospect is linked to that listing instead of making a second one.
export async function convert(fd: FormData) {
  const u = await requireSales(), id = Number(fd.get("id")), p = await load(u, id);
  if (!p || p.businessId) back(`/sales/p/${id}`, "Already converted.");
  const existing = await db.business.findFirst({ where: { whatsapp: "91" + p!.mobile } });
  // linking shows that listing's claim link and payments, so it has to be their own
  if (existing && !mayLink(u, existing)) back(`/sales/p/${id}`, "That number is already listed by someone else. Ask an admin to link it.");
  const b = existing ?? await db.business.create({ data: {
    slug: `${p!.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${p!.destination.slug}-${Date.now().toString(36)}`,
    name: p!.name, description: `${p!.name}: ${p!.category.name.toLowerCase()} in ${p!.destination.name}.`, ownerName: p!.contact,
    whatsapp: "91" + p!.mobile, phone: "+91" + p!.mobile, address: p!.destination.name, destinationId: p!.destinationId, categoryId: p!.categoryId,
    createdById: p!.assignedToId ?? u.id, claimToken: randomBytes(24).toString("base64url"),
  } });
  await db.prospect.update({ where: { id }, data: { businessId: b.id } });
  if (!existing) await tellAdmins("listing", `New listing from sales waiting for approval: ${b.name}`, "/admin/approvals");
  await log(id, u.id, "convert", existing ? `Linked to existing listing ${b.name}` : "Listing created, waiting for approval");
  await audit(u.id, existing ? "prospect.link" : "business.assisted", `business:${b.id}`, `prospect:${id}`);
  back(`/sales/p/${id}`, existing ? "That number was already listed, so the prospect is now linked to it." : "Listing created. It goes live after approval; send the owner the claim link below.");
}

// PAY-12 / CRM-06: cash, bank or UPI collected in person; pending until an admin approves, then activation marks the prospect Paid
export async function recordOffline(fd: FormData) {
  const u = await requireSales(), to = s(fd, "back") || "/sales/listings";
  const id = Number(fd.get("businessId")), method = s(fd, "method"), reference = s(fd, "reference").slice(0, 100);
  const biz = await db.business.findFirst({ where: { id, ...(u.isAdmin ? {} : { createdById: u.id }) } });
  if (!biz || !OFFLINE.includes(method) || !reference) back(to, "Choose a listing and method, and enter the receipt / UTR number.");
  const file = fd.get("proof");
  let proof: string | undefined;
  if (file instanceof File && file.size) {
    try { proof = await processPhoto(Buffer.from(await file.arrayBuffer()), 300); } catch (e) { back(to, (e as Error).message); }
  }
  const r = await createPayment(id, s(fd, "plan"), method, u.id, s(fd, "gstin").toUpperCase() || null, { reference, proof });
  if ("error" in r) back(to, r.error ?? "");
  const pay = (r as { payment: { id: number; totalPaise: number } }).payment;
  await audit(u.id, "payment.offline", `payment:${pay.id}`, `${method} ${rupees(pay.totalPaise)} ref ${reference}`);
  const p = await db.prospect.findFirst({ where: { businessId: id, stage: { notIn: ["paid", "payment_pending"] } } });
  if (p) { await db.prospect.update({ where: { id: p.id }, data: { stage: "payment_pending" } }); await log(p.id, u.id, "stage", `${STAGE_LABEL[p.stage as Stage]} → Payment pending: ${rupees(pay.totalPaise)} ${method} recorded`, "payment_pending"); }
  back(to, `Recorded ${rupees(pay.totalPaise)} for ${biz!.name}. It activates once an admin approves it.`);
}
