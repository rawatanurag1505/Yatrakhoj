// Support requests an owner sends from the dashboard. They are ContactMessage rows with a userId, so they sit in
// /admin/messages next to the public contact form, and the replies on both sides are ContactReply rows.
import { z } from "zod";
import { db } from "./db";
import { notifyUsers } from "./inbox";
import { notify } from "./notifications";

export const TOPICS = ["Listing or approval", "Photos or details", "Plan or payment", "Enquiries and leads", "Reviews", "Account or login", "Something else"] as const;
export const DAILY_LIMIT = 5, REPLY_LIMIT = 20; // ponytail: per day, enough to stop a flood

// waiting = our turn; replied = we answered; closed = marked done without an answer on top
export const statusOf = (m: { handled: boolean; replies: { fromAdmin: boolean }[] }) => (!m.handled ? "waiting" : m.replies.at(-1)?.fromAdmin ? "replied" : "closed");

const Request = z.object({ topic: z.enum(TOPICS), subject: z.string().trim().min(3).max(120), message: z.string().trim().min(10).max(3000), businessId: z.coerce.number().int().nonnegative() });
const Reply = z.string().trim().min(1).max(3000);
const dayAgo = () => new Date(Date.now() - 864e5);

export const myListings = (userId: number) => db.business.findMany({ where: { OR: [{ ownerId: userId }, { staff: { some: { userId } } }] }, select: { id: true, name: true }, orderBy: { name: "asc" } });
export const myRequests = (userId: number) => db.contactMessage.findMany({ where: { userId }, include: { replies: { orderBy: { id: "asc" } } }, orderBy: { id: "desc" }, take: 50 });

// ponytail: full admins only; add custom roles that hold "messages" if someone else starts answering
const tellAdmins = async (text: string) => notifyUsers((await db.user.findMany({ where: { isAdmin: true, blocked: false }, select: { id: true } })).map((a) => a.id), text, "/admin/messages");

type Who = { id: number; name: string | null; email: string | null; mobile: string };

export async function openRequest(user: Who, input: unknown): Promise<{ id: number } | { error: string }> {
  const p = Request.safeParse(input);
  if (!p.success) return { error: "Choose a topic, write a subject, and describe the problem in at least 10 characters." };
  if ((await db.contactMessage.count({ where: { userId: user.id, createdAt: { gt: dayAgo() } } })) >= DAILY_LIMIT) return { error: `You can send ${DAILY_LIMIT} requests a day. Reply on an earlier one instead.` };
  const listing = (await myListings(user.id)).find((b) => b.id === p.data.businessId); // only a listing of your own
  const m = await db.contactMessage.create({
    data: { userId: user.id, businessId: listing?.id ?? null, name: user.name || listing?.name || user.mobile, email: user.email ?? "", phone: user.mobile, reason: p.data.topic, subject: p.data.subject, message: p.data.message },
  });
  await tellAdmins(`New support request from ${m.name}: ${m.subject}`);
  return { id: m.id };
}

// The owner writes again: the request is ours to answer once more. Returns what went wrong, or null.
export async function ownerReply(userId: number, id: number, text: unknown): Promise<string | null> {
  const p = Reply.safeParse(text);
  if (!p.success) return "Write your reply first (up to 3,000 characters).";
  const m = await db.contactMessage.findFirst({ where: { id, userId } });
  if (!m) return "That request was not found.";
  if ((await db.contactReply.count({ where: { messageId: id, fromAdmin: false, createdAt: { gt: dayAgo() } } })) >= REPLY_LIMIT) return "That is a lot of replies for one day. Please wait for an answer.";
  await db.$transaction([db.contactReply.create({ data: { messageId: id, fromAdmin: false, body: p.data } }), db.contactMessage.update({ where: { id }, data: { handled: false } })]);
  await tellAdmins(`${m.name} replied on: ${m.subject}`);
  return null;
}

// Our answer. The owner hears in the in-app inbox, and by push or email where they have those on.
export async function adminReply(id: number, text: unknown) {
  const p = Reply.safeParse(text), m = await db.contactMessage.findUnique({ where: { id } });
  if (!p.success || !m?.userId) return null; // public contact messages are answered by email, not here
  const [reply] = await db.$transaction([db.contactReply.create({ data: { messageId: id, fromAdmin: true, body: p.data } }), db.contactMessage.update({ where: { id }, data: { handled: true } })]);
  const title = `YatraKhoj replied: ${m.subject}`, url = `/dashboard/support?open=${id}#r${id}`;
  await notifyUsers([m.userId], title, url);
  const owner = await db.user.findUnique({ where: { id: m.userId } });
  if (owner && !owner.blocked) {
    const email = { subject: `YatraKhoj: ${title}`, text: `${p.data}\n\nRead and reply: ${process.env.SITE_URL ?? "http://localhost:3000"}${url}` };
    for (const channel of ["push", "email"] as const) await notify({ mobile: owner.mobile, channel, purpose: "alerts", event: "support_reply", dedupe: `support_reply:${reply.id}:${channel}`, push: { title, body: p.data.slice(0, 120), url }, email });
  }
  return m;
}
