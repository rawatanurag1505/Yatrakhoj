import { db } from "./db";

// PROMO-13: Premium only. ponytail: budget bounds are a sanity check, not a pricing rule; set real ones when the offer is priced.
export const PROMO_PLAN = "premium";
export const MAX_BUDGET = 1_000_000;
export const MAX_OPEN = 3; // waiting or in progress, per business
export const STATUSES = ["new", "in_progress", "done", "declined"] as const;
export const OPEN = ["new", "in_progress"];

export async function requestPromotion(b: { id: number; plan: string }, userId: number, input: { budget: number; note: string; campaignId?: number }) {
  if (b.plan !== PROMO_PLAN) return "Promotion requests come with the Premium plan.";
  if (!Number.isInteger(input.budget) || input.budget < 1 || input.budget > MAX_BUDGET) return "Enter a budget in whole rupees, up to ₹10,00,000.";
  const note = input.note.trim().slice(0, 1000);
  if (note.length < 10) return "Tell us in a line or two what you want to promote.";
  // only this business's own creatives can be attached
  const campaignId = input.campaignId ? (await db.campaign.findFirst({ where: { id: input.campaignId, businessId: b.id } }))?.id : undefined;
  if (input.campaignId && !campaignId) return "That creative isn't yours.";
  if ((await db.promoRequest.count({ where: { businessId: b.id, status: { in: OPEN } } })) >= MAX_OPEN) return `You already have ${MAX_OPEN} requests open. We'll get to them first.`;
  await db.promoRequest.create({ data: { businessId: b.id, budget: input.budget, note, campaignId, createdById: userId } });
  return null;
}

// Who handles what: admins every request, a sales executive only those for businesses they own in sales (createdById)
export const handledBy = (u: { id: number; isAdmin: boolean }) => (u.isAdmin ? {} : { business: { createdById: u.id } });

export async function updatePromotion(u: { id: number; isAdmin: boolean }, id: number, status: string, reply: string) {
  if (!(STATUSES as readonly string[]).includes(status)) return 0;
  const r = await db.promoRequest.updateMany({ where: { id, ...handledBy(u) }, data: { status, reply: reply.trim().slice(0, 1000), handledById: u.id } });
  return r.count;
}
