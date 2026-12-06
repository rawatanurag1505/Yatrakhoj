import { db } from "./db";
import { attrsFromForm, pinFromForm, priceFromForm } from "./attributes";

// BIZ-04 + Phase 3 groundwork: price range, exact pin, structured details, Hindi text. The dashboard form and the app API both call this
// with a way to read each field (get) and each multi-value field (all). Returns the message to show; ok is false when nothing was saved.
export async function saveDetails(bid: number, g: (k: string) => string, all: (k: string) => string[]): Promise<{ ok: boolean; message: string }> {
  const b = await db.business.findUniqueOrThrow({ where: { id: bid }, include: { category: true, destination: true } });
  const price = priceFromForm(g("priceFrom"), g("priceTo"));
  if (!price) return { ok: false, message: "Prices are whole rupees, and “up to” can't be lower than “from”." };
  const pin = pinFromForm(g("pin"), b.destination);
  if (!pin) return { ok: false, message: `The location should look like 30.4833, 79.0833 and be within 60 km of ${b.destination.name}.` };
  // Hindi is optional; empty clears it so the English shows again
  const hi = { nameHi: g("nameHi").slice(0, 100) || null, descriptionHi: g("descriptionHi").slice(0, 2000) || null };
  const attrs = attrsFromForm(b.category.groupName, g, all);
  await db.business.update({ where: { id: bid }, data: { ...price, ...pin, ...hi, attrs: JSON.stringify(attrs) } });
  return { ok: true, message: "Details saved." };
}
