import { cookies } from "next/headers";
import { db } from "./db";
import { istDay } from "./ist";

// Analytics are opt-in (NFR-COMP-07, DPDP Act). Until a visitor taps Accept, nothing is recorded about them: no events, no session
// cookie, no campaign attribution, no GA4. Sign-in, enquiries and reviews work the same either way.
export const CONSENT = "yk_consent"; // "yes" | "no"; absent = not asked yet
export const analyticsOn = async () => (await cookies()).get(CONSENT)?.value === "yes";
export const consentAsked = async () => !!(await cookies()).get(CONSENT)?.value;

// What a banner or footer click adds to the daily totals, given the cookie before it. Repeating a choice adds nothing.
export function consentEvent(before: string | undefined, choice: "yes" | "no" | "reset") {
  if (choice === "reset") return before === "yes" ? "withdrawn" : null;
  return before === choice ? null : choice === "yes" ? "accepted" : "declined";
}

export async function countConsent(choice: string, day = istDay(Date.now())) {
  await db.consentCount.upsert({ where: { day_choice: { day, choice } }, create: { day, choice, count: 1 }, update: { count: { increment: 1 } } });
}
