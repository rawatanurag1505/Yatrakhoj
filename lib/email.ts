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
