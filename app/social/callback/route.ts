import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { audit } from "@/lib/admin";
import { db } from "@/lib/db";
import { currentUser, ownBusinesses } from "@/lib/session";
import { exchange, PLATFORMS, readState, seal, STATE_COOKIE } from "@/lib/social";

// SOC-01/04: Meta and Google send the owner back here. The state must match the cookie set when they pressed Connect,
// and the business is re-checked against the signed-in owner, so a forged or replayed callback stores nothing.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, jar = await cookies(), st = readState(jar.get(STATE_COOKIE)?.value, q.get("state"));
  jar.delete(STATE_COOKIE);
  const user = await currentUser(), b = st && user && (await db.business.findFirst({ where: { id: st.bid, ...ownBusinesses(user) } }));
  if (!st || !b) return new Response("This connection link has expired. Go back to your dashboard and press Connect again.", { status: 400 });
  let msg: string;
  if (!q.get("code")) msg = "Connection cancelled.";
  else try {
    const a = await exchange(st.platform, q.get("code")!);
    const data = { externalId: a.externalId, name: a.name, accessToken: seal(a.accessToken), refreshToken: a.refreshToken ? seal(a.refreshToken) : null, expiresAt: a.expiresAt ?? null, status: "ok" };
    await db.socialAccount.upsert({ where: { businessId_platform: { businessId: b.id, platform: st.platform } }, create: { businessId: b.id, platform: st.platform, ...data }, update: data });
    await audit(user!.id, "social.connect", `business:${b.id}`, `${st.platform} · ${a.name}`);
    msg = `Connected ${PLATFORMS[st.platform].label}: ${a.name}.`;
  } catch (e) { msg = `Couldn't connect ${PLATFORMS[st.platform].label}: ${(e as Error).message}`; }
  redirect(`/dashboard/${b.id}?s=profile&msg=${encodeURIComponent(msg)}#social`);
}
