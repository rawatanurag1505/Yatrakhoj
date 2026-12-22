"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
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
// ponytail: a hidden "website" field catches simple bots, and 5 messages per email a day stops a flood; add a CAPTCHA if spam gets through
export async function sendMessage(fd: FormData) {
  const base = fd.get("lang") === "hi" ? "/hi/contact" : "/contact";
  if (fd.get("website")) redirect(`${base}?sent=1`); // a bot filled the hidden field: look like it worked
  const p = Form.safeParse(Object.fromEntries(fd));
  if (!p.success) redirect(`${base}?error=invalid#contact`);
  const recent = await db.contactMessage.count({ where: { email: p.data.email, createdAt: { gt: new Date(Date.now() - 864e5) } } });
  if (recent >= 5) redirect(`${base}?error=limit#contact`);
  await db.contactMessage.create({ data: p.data });
  await tellAdmins("message", `New contact message from ${p.data.name}: ${p.data.subject}`, "/admin/messages");
  redirect(`${base}?sent=1#contact`);
}
