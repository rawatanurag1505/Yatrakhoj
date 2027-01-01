// Comments on blog articles. Anyone can leave one; admins approve and delete them under /admin/comments.
import { z } from "zod";
import { digest } from "./auth";
import { PAGE_KIND, visible } from "./blog";
import { captchaKey, checkCaptcha } from "./captcha";
import { db } from "./db";
import { limit } from "./limit";
import { spamReason } from "./reviews";
import { tellAdmins } from "./settings";

const Form = z.object({ name: z.string().trim().min(2).max(60), text: z.string().trim().min(3).max(1000) });
export type Outcome = "live" | "waiting" | "invalid" | "captcha" | "limit" | "gone";

export async function postComment(slug: string, fd: FormData, ip: string): Promise<Outcome> {
  if (fd.get("website")) return "waiting"; // a bot filled the hidden field: look like it worked
  const p = Form.safeParse(Object.fromEntries(fd));
  if (!p.success) return "invalid";
  const post = await db.post.findFirst({ where: { slug, kind: { not: PAGE_KIND }, ...visible() }, select: { id: true } });
  if (!post) return "gone";
  const check = await checkCaptcha(fd, "comment");
  if (check === "fail") return "captcha";
  if (!(await limit(`comment:${digest(ip)}`, 10, 3600_000))) return "limit";
  // without reCAPTCHA nothing goes up unread; with it, only a low score, a link, a phone number or abuse waits
  const status = captchaKey() && check === "ok" && !spamReason(`${p.data.name} ${p.data.text}`) ? "published" : "pending";
  await db.comment.create({ data: { postId: post.id, status, ...p.data } });
  await tellAdmins("comment", `New blog comment from ${p.data.name}${status === "pending" ? ", waiting for approval" : ""}.`, "/admin/comments");
  return status === "published" ? "live" : "waiting";
}
