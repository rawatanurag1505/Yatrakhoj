import { z } from "zod";
import { verifyOtp } from "@/lib/auth";
import { newSession } from "@/lib/session";

// Trades the code for a token an app sends as "Authorization: Bearer <token>". It is a normal 30-day session, so it can be revoked
// like any other. Admin accounts need a password on the website and can't use this door.
export async function POST(req: Request) {
  const p = z.object({ mobile: z.string().regex(/^\d{10}$/), code: z.string().regex(/^\d{6}$/) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "Enter the 10-digit mobile number and the 6-digit code." }, { status: 400 });
  const r = await verifyOtp(p.data.mobile, p.data.code);
  if (!r.ok) return Response.json({ error: r.error }, { status: 401 });
  if (r.value.blocked) return Response.json({ error: "This account has been blocked. Contact YatraKhoj support." }, { status: 403 });
  if (r.value.isAdmin) return Response.json({ error: "Admin accounts sign in on the website." }, { status: 403 });
  const { token, expires } = await newSession(r.value.id);
  return Response.json({ token, expiresAt: expires.toISOString(), user: { id: r.value.id, mobile: r.value.mobile, name: r.value.name } });
}
