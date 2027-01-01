"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { checkCaptcha } from "@/lib/captcha";
import { db } from "@/lib/db";
import { digest } from "@/lib/auth";
import { clientIp, limit } from "@/lib/limit";
import { tellAdmins } from "@/lib/settings";
import { REASONS } from "./reasons";

const Form = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(120),
  phone: z.string().trim().max(20).regex(/^[0-9+\s-]*$/),
  reason: z.enum(REASONS as [string, ...string[]]),
  subject: z.string().trim().min(3).max(120),
  message: z.string().trim().min(10).max(3000),
});

// Plain form post, so it works without JavaScript: answer by redirecting back with ?sent=1 or ?error=
// ponytail: a hidden "website" field catches simple bots, reCAPTCHA (when its keys are set) the rest, and 5 messages per email a day stops a flood
export async function sendMessage(fd: FormData) {
  const base = fd.get("lang") === "hi" ? "/hi/contact" : "/contact";
  if (fd.get("website")) redirect(`${base}?sent=1`); // a bot filled the hidden field: look like it worked
  const p = Form.safeParse(Object.fromEntries(fd));
  if (!p.success) redirect(`${base}?error=invalid#contact`);
  const check = await checkCaptcha(fd, "contact");
  if (check === "fail") redirect(`${base}?error=captcha#contact`);
  const recent = await db.contactMessage.count({ where: { email: p.data.email, createdAt: { gt: new Date(Date.now() - 864e5) } } });
  // the email is whatever the sender types, so the address is capped as well
  const ip = await clientIp().catch(() => ""); // no request to read it from: contact-check calls this directly
  if (recent >= 5 || (ip && !(await limit(`contact:${digest(ip)}`, 10, 3600_000)))) redirect(`${base}?error=limit#contact`);
  // a low score may still be a customer: keep the message, marked, and don't alert anyone to it
  await db.contactMessage.create({ data: { ...p.data, ...(check === "low" && { subject: `[Possible spam] ${p.data.subject}` }) } });
  if (check === "ok") await tellAdmins("message", `New contact message from ${p.data.name}: ${p.data.subject}`, "/admin/messages");
  redirect(`${base}?sent=1#contact`);
}
