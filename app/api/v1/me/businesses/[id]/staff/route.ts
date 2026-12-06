import { body, mine, own, ownError } from "@/lib/api";
import { PERMS, type Perm } from "@/lib/session";
import { listStaff, setStaff } from "@/lib/staff";

type Ctx = { params: Promise<{ id: string }> };

// Owner or admin only. permissions is any of "enquiries", "photos", "reviews".
export const GET = (_: Request, { params }: Ctx) => mine(async (u) => {
  const list = await listStaff(u, Number((await params).id));
  return list ? own({ data: list.map((s) => ({ userId: s.userId, mobile: s.user.mobile, name: s.user.name, permissions: s.perms.split(",").filter(Boolean) })) }) : ownError("Not found.", 404);
});

// { mobile: "9876543210", permissions: ["enquiries", "photos"] }: adds the person, or replaces the permissions of someone already on the list
export const POST = (req: Request, { params }: Ctx) => mine(async (u) => {
  const b = await body(req);
  if (!b || !Array.isArray(b.permissions)) return ownError("Send {\"mobile\": \"...\", \"permissions\": [\"enquiries\"]}.", 400);
  const r = await setStaff(u, Number((await params).id), String(b.mobile ?? "").trim(), b.permissions.filter((p): p is Perm => (PERMS as readonly unknown[]).includes(p)));
  return r.ok ? own({ ok: true, message: r.message }) : ownError(r.message, r.notFound ? 404 : 400);
});
