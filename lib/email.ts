// Plain-text email through Resend's HTTP API (no dependency). Without RESEND_API_KEY it logs in dev and throws in production,
// the same way sendSms does. EMAIL_FROM must be an address on a domain verified at Resend, e.g. "YatraKhoj <hello@yatrakhoj.in>".
import { createHmac, timingSafeEqual } from "node:crypto";

const SITE = () => process.env.SITE_URL ?? "http://localhost:3000";

export async function sendEmail(to: string, subject: string, text: string): Promise<string> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV === "production") throw new Error("RESEND_API_KEY is not set");
    console.log(`[dev email] to ${to}: ${subject}\n${text}`);
    return "dev";
  }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", signal: AbortSignal.timeout(10_000), headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM || "YatraKhoj <onboarding@resend.dev>", to: [to], subject, text }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Resend: ${j.message ?? r.status}`);
  return String(j.id ?? "");
}

// Proves the reader controls the address: the link only works for this user and this exact email, and is signed with AUTH_SECRET.
const sign = (userId: number, email: string) => createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`email:${userId}:${email}`).digest("hex").slice(0, 32);
export const confirmLink = (userId: number, email: string) => `${SITE()}/dashboard/notifications/confirm?u=${userId}&t=${sign(userId, email)}`;
export function confirmOk(userId: number, email: string, token: string) {
  const a = Buffer.from(sign(userId, email)), b = Buffer.from(token);
  return !!process.env.AUTH_SECRET && a.length === b.length && timingSafeEqual(a, b);
}

// Production needs a key and a sender on a verified domain. Without them nothing reaches people, so don't offer what depends on email.
export const mailOn = () => process.env.NODE_ENV !== "production" || !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

// Password reset: signed, not stored. The signature covers the current password hash, so a link dies once the password changes.
export const RESET_COOKIE = "yk_reset";
type Resettable = { id: number; email: string | null; passwordHash: string | null };
const resetSign = (u: Resettable, exp: number) => createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`reset:${u.id}:${u.email}:${exp}:${u.passwordHash}`).digest("hex");
export function resetToken(u: Resettable, now = Date.now()) {
  const exp = now + 3600_000; // one hour
  return `${u.id}.${exp}.${resetSign(u, exp)}`;
}
export const resetLink = (token: string) => `${SITE()}/login/reset/open?t=${token}`;
export function resetOk(u: Resettable, token: string, now = Date.now()) {
  const [id, exp, sig = ""] = token.split(".");
  if (!process.env.AUTH_SECRET || Number(id) !== u.id || !(Number(exp) > now)) return false;
  const a = Buffer.from(resetSign(u, Number(exp))), b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}
