// NOT-07: the in-app notification inbox. A failed notification must never break the action that caused it.
import { db } from "./db";
import type { Perm } from "./session";

export async function notifyUsers(userIds: number[], text: string, href: string) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return;
  await db.inboxItem.createMany({ data: ids.map((userId) => ({ userId, text: text.slice(0, 300), href })) }).catch((e) => console.error("notify failed", e));
}

// The owner, plus staff who hold the permission (staff never hear about things they can't open)
export async function notifyOwner(businessId: number, text: string, href: string, perm?: Perm) {
  const b = await db.business.findUnique({ where: { id: businessId }, select: { ownerId: true, staff: { where: perm ? { pending: false, perms: { contains: perm } } : { id: -1 }, select: { userId: true } } } });
  if (b) await notifyUsers([...(b.ownerId ? [b.ownerId] : []), ...b.staff.map((s) => s.userId)], text, href);
}

export const unreadCount = (userId: number) => db.inboxItem.count({ where: { userId, readAt: null } });
export const inbox = (userId: number) => db.inboxItem.findMany({ where: { userId }, orderBy: { id: "desc" }, take: 50 });
export const markAllRead = (userId: number) => db.inboxItem.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
