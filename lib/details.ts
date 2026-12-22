import { db } from "./db";
import { attrsFromForm, pinFromForm, priceFromForm } from "./attributes";
import { proposeChange } from "./changes";
import { choices } from "./choices";
import { monthsFrom } from "./closure";
import { rows } from "./destination";
import { callsFromForm, hoursFromForm } from "./hours";
import { planLimits } from "./limits";

export const MAX_ALSO = 4;
// PROF-10: how many FAQs each plan may publish
export const FAQ_LIMIT: Record<string, number> = { free: 3, starter: 5, growth: 10, business: 15, premium: 20 };
export const faqText = (raw: string, plan: string, max = FAQ_LIMIT[plan] ?? FAQ_LIMIT.free) =>
  rows(raw).filter((r) => r[0] && r[1]).slice(0, max).map((r) => `${r[0].slice(0, 150)} | ${r.slice(1).join(" / ").slice(0, 500)}`).join("\n");

// BIZ-04 + Phase 3 groundwork: price range, exact pin, opening hours, structured details, Hindi text. The dashboard form calls this
// with a way to read each field (get) and each multi-value field (all). Returns the message to show; ok is false when nothing was saved.
export async function saveDetails(bid: number, g: (k: string) => string, all: (k: string) => string[], byAdmin = false): Promise<{ ok: boolean; message: string }> {
  const b = await db.business.findUniqueOrThrow({ where: { id: bid }, include: { category: true, destination: true } });
  const price = priceFromForm(g("priceFrom"), g("priceTo"));
  if (!price) return { ok: false, message: "Prices are whole rupees, and “up to” can't be lower than “from”." };
  const pin = pinFromForm(g("pin"), b.destination);
  if (!pin) return { ok: false, message: `The location should look like 30.4833, 79.0833 and be within 60 km of ${b.destination.name}.` };
  // Hindi is optional; empty clears it so the English shows again
  const hi = { nameHi: g("nameHi").slice(0, 100) || null, descriptionHi: g("descriptionHi").slice(0, 2000) || null };
  const attrs = attrsFromForm(b.category.groupName, g, all, await choices());
  const hours = hoursFromForm(g);
  if (hours === null) return { ok: false, message: "Opening hours: each open day needs an opening time that is before its closing time." };
  const calls = callsFromForm(g);
  if (calls === null) return { ok: false, message: "Calling hours: the start time must be before the end time." };
  // BIZ-05: other published destinations it serves, at most 4 (never its own)
  const also = [...new Set(all("also").map(Number))].filter((n) => Number.isInteger(n) && n !== b.destinationId).slice(0, MAX_ALSO);
  const ok = await db.destination.findMany({ where: { id: { in: also }, published: true }, select: { id: true } });
  await db.business.update({ where: { id: bid }, data: {
    ...price, ...hi, attrs: JSON.stringify(attrs), hours, calls, alsoIn: { set: ok }, infoUpdatedAt: new Date(),
    faqs: faqText(g("faqs"), b.plan, (await planLimits(b.plan)).faqs), closedMonths: monthsFrom(all("closed_month")), tempClosed: !!g("temp_closed"), hiddenPlaces: all("hide_place").join("\n").slice(0, 2000),
  } });
  // DASH-05: the map pin is a sensitive field, so on a live listing a new location waits for an admin
  const moved = await proposeChange(b, pin, byAdmin);
  return { ok: true, message: moved === "queued" ? "Details saved. The new location will go live once our team approves it." : "Details saved." };
}
