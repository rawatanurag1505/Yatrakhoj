import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { record } from "@/lib/analytics";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/session";

const Ev = z.object({
  type: z.string().max(40), businessId: z.number().int().optional(), businessIds: z.array(z.number().int()).max(60).optional(),
  destinationId: z.number().int().optional(), source: z.string().max(40).optional(),
  props: z.record(z.string().max(20), z.union([z.string().max(120), z.number(), z.boolean()])).optional(),
});
const Body = z.object({ events: z.array(Ev).max(10) });

// Browser beacon. Always 204 so tracking never breaks a page. ponytail: no per-IP rate limit; dedupe caps what one session can add
export async function POST(req: Request) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return new Response(null, { status: 204 });
  const jar = await cookies();
  let sid = jar.get("yk_sid")?.value;
  if (!sid || !/^[\w-]{16,40}$/.test(sid)) {
    sid = randomBytes(16).toString("base64url");
    jar.set("yk_sid", sid, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 86400 });
  }
  const user = await currentUser();
  const teamOf = new Set(user ? (await db.business.findMany({ where: { OR: [{ ownerId: user.id }, { staff: { some: { userId: user.id } } }] }, select: { id: true } })).map((b) => b.id) : []);
  await record(p.data.events, { sid, ua: req.headers.get("user-agent") ?? "", userId: user?.id ?? null, isAdmin: !!user?.isAdmin, teamOf });
  return new Response(null, { status: 204 });
}
