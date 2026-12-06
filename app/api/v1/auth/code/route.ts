import { z } from "zod";
import { requestOtp } from "@/lib/auth";

// Same one-time code as the website, with the same limits (30 s between codes, 5 an hour). Send as JSON: { "mobile": "9876543210" }
export async function POST(req: Request) {
  const p = z.object({ mobile: z.string().regex(/^\d{10}$/) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "Enter a 10-digit mobile number." }, { status: 400 });
  const r = await requestOtp(p.data.mobile);
  return r.ok ? Response.json({ sent: true }) : Response.json({ error: r.error }, { status: 429 });
}
