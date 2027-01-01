import { CMP_COOKIE } from "@/lib/analytics";
import { CONSENT, consentEvent, countConsent } from "@/lib/consent";
import { cookies } from "next/headers";

// { choice: "yes" | "no" | "reset" }. Saying no or resetting also removes the cookies analytics had set (they are HttpOnly, so only the server can).
export async function POST(req: Request) {
  // another site can post a plain form here, but not JSON without our permission
  if (!req.headers.get("content-type")?.startsWith("application/json")) return Response.json({ error: "Send JSON." }, { status: 415 });
  const choice = ((await req.json().catch(() => null)) as { choice?: string } | null)?.choice;
  if (choice !== "yes" && choice !== "no" && choice !== "reset") return Response.json({ error: "Choose yes, no or reset." }, { status: 400 });
  const jar = await cookies(), event = consentEvent(jar.get(CONSENT)?.value, choice);
  if (choice === "reset") jar.delete(CONSENT);
  else jar.set(CONSENT, choice, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 365 * 86400 });
  if (choice !== "yes") { jar.delete("yk_sid"); jar.delete(CMP_COOKIE); }
  // a failed count must never stop someone declining or withdrawing
  // ponytail: no rate limit, so totals can be padded by a script; limiting by IP would mean storing data about decliners
  if (event) await countConsent(event).catch((e) => console.error("consent count failed", e));
  return Response.json({ ok: true });
}
