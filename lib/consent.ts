import { cookies } from "next/headers";

// Analytics are opt-in (NFR-COMP-07, DPDP Act). Until a visitor taps Accept, nothing is recorded about them: no events, no session
// cookie, no campaign attribution, no GA4. Sign-in, enquiries and reviews work the same either way.
export const CONSENT = "yk_consent"; // "yes" | "no"; absent = not asked yet
export const analyticsOn = async () => (await cookies()).get(CONSENT)?.value === "yes";
export const consentAsked = async () => !!(await cookies()).get(CONSENT)?.value;
