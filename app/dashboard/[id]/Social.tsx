import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { FacebookLogo, InstagramLogo, YoutubeLogo } from "@phosphor-icons/react/dist/ssr";
import { audit } from "@/lib/admin";
import { db } from "@/lib/db";
import { currentUser, ownBusinesses } from "@/lib/session";
import { authUrl, canConnect, canPublish, disconnect, isPlatform, newState, PLATFORMS, STATE_COOKIE, type Platform } from "@/lib/social";

const ICON = { facebook: FacebookLogo, instagram: InstagramLogo, youtube: YoutubeLogo };
const back = (bid: number, msg: string): never => redirect(`/dashboard/${bid}?s=profile&msg=${encodeURIComponent(msg)}#social`);
// owner or admin only (no staff permission covers social accounts)
export const owned = async (bid: number) => { const u = await currentUser(); return u && (await db.business.findFirst({ where: { id: bid, ...ownBusinesses(u) } })) ? u : null; };

async function connect(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid")), p = fd.get("platform");
  if (!(await owned(bid)) || !isPlatform(p) || !canConnect(p)) return;
  const state = newState(bid, p);
  (await cookies()).set(STATE_COOKIE, state, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 600, path: "/social/callback" });
  redirect(authUrl(p, state));
}

// SOC-05
async function remove(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid")), u = await owned(bid);
  const a = u && (await db.socialAccount.findFirst({ where: { id: Number(fd.get("id")), businessId: bid } }));
  if (!a) return;
  await disconnect(a.id);
  await audit(u!.id, "social.disconnect", `business:${bid}`, `${a.platform} · ${a.name}`);
  back(bid, `Disconnected ${a.name}. Its access has been deleted from YatraKhoj.`);
}

// SOC-01: website, http(s) only so the profile link can't run script
async function saveWebsite(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid")), raw = String(fd.get("website") ?? "").trim();
  if (!(await owned(bid))) return;
  let website: string | null = null;
  if (raw) {
    try { const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) throw 0; website = u.href; }
    catch { back(bid, "That doesn't look like a website address."); }
  }
  await db.business.update({ where: { id: bid }, data: { website: website?.slice(0, 200) ?? null } });
  back(bid, website ? "Website saved." : "Website removed.");
}

export default async function Social({ b }: { b: { id: number; website: string | null } }) {
  const accounts = await db.socialAccount.findMany({ where: { businessId: b.id } });
  return (
    <section id="social" className="scroll-mt-24 space-y-4">
      <div><h2 className="text-xl font-semibold tracking-tight">Social accounts</h2>
        <p className="text-sm text-gray-600">Connect your accounts to post creatives from Promote. Downloading a creative and posting it yourself always works.</p></div>
      <ul className="divide-y divide-gray-200 rounded-[1.25rem] border border-gray-200/80 bg-white text-sm">
        {(Object.keys(PLATFORMS) as Platform[]).map((p) => {
          const a = accounts.find((x) => x.platform === p), Icon = ICON[p];
          return (
            <li key={p} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3"><Icon size={22} />
                <div><p className="font-medium">{PLATFORMS[p].label}</p>
                  <p className={`text-xs ${a?.status === "expired" ? "font-medium text-red-700" : "text-gray-500"}`}>
                    {!a ? "Not connected" : a.status === "expired" ? `${a.name}: stopped working. Reconnect to keep posting.` : `${a.name}${p === "youtube" ? " · connected (YouTube takes videos, so creatives aren't posted there)" : canPublish(p) ? " · ready to post" : " · direct posting opens once Meta approves it"}`}
                  </p></div></div>
              <div className="flex gap-2">
                {(!a || a.status === "expired") && (canConnect(p)
                  ? <form action={connect}><input type="hidden" name="bid" value={b.id} /><input type="hidden" name="platform" value={p} /><button className="btn-primary h-9 px-4">{a ? "Reconnect" : "Connect"}</button></form>
                  : <span className="text-xs text-gray-500">Not available yet</span>)}
                {a && <form action={remove}><input type="hidden" name="bid" value={b.id} /><input type="hidden" name="id" value={a.id} /><button className="btn-ghost h-9 px-4">Disconnect</button></form>}
              </div>
            </li>
          );
        })}
      </ul>
      <form action={saveWebsite} className="flex flex-wrap items-end gap-2"><input type="hidden" name="bid" value={b.id} />
        <label className="label flex-1">Website <input name="website" type="text" inputMode="url" maxLength={200} defaultValue={b.website ?? ""} placeholder="www.example.com" className="input" /></label>
        <button className="btn-ghost h-11 px-4">Save</button>
      </form>
    </section>
  );
}
