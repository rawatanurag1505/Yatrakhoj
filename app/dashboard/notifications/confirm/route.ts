import { db } from "@/lib/db";
import { confirmOk } from "@/lib/email";

// ANL-07: the link in the confirmation email. No sign-in needed (it is opened from a mail app), so the signed token is the proof.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, id = Number(q.get("u")), u = id ? await db.user.findUnique({ where: { id } }) : null;
  const ok = !!u?.email && confirmOk(u.id, u.email, q.get("t") ?? "");
  if (ok) await db.user.update({ where: { id: u!.id }, data: { emailVerifiedAt: new Date() } });
  const msg = ok ? "Email confirmed. Your weekly summary will start next Monday." : "That confirmation link isn't valid any more. Save your email again to get a new one.";
  return Response.redirect(new URL(`/dashboard/notifications?msg=${encodeURIComponent(msg)}`, process.env.SITE_URL ?? req.url), 302);
}
