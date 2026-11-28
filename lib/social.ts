import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "./db";

// 7.3 Social media integration. Business rule: tokens never reach the page, staff or logs. They are sealed here,
// omitted from queries by default (lib/db.ts), and provider errors are reported from the response body only
// (Graph API calls carry the token in the URL).
const SITE = () => process.env.SITE_URL ?? "http://localhost:3000";
const GRAPH = "https://graph.facebook.com/v23.0";
export const REDIRECT = () => `${SITE()}/social/callback`; // register this one URL with Meta and Google
export const STATE_COOKIE = "yk_oauth";

// SOC-04: smallest scopes that work. pages_read_engagement is a required companion of pages_manage_posts.
// YouTube is connect-only: its API takes videos, and creatives are images.
export const PLATFORMS = {
  facebook: { label: "Facebook Page", via: "meta", scope: "pages_show_list,pages_read_engagement,pages_manage_posts" },
  instagram: { label: "Instagram Business", via: "meta", scope: "pages_show_list,instagram_basic,instagram_content_publish" },
  youtube: { label: "YouTube channel", via: "google", scope: "https://www.googleapis.com/auth/youtube.readonly" },
} as const;
export type Platform = keyof typeof PLATFORMS;
export const isPlatform = (p: unknown): p is Platform => typeof p === "string" && p in PLATFORMS;

const app = (p: Platform) => PLATFORMS[p].via === "meta"
  ? { id: process.env.META_APP_ID, secret: process.env.META_APP_SECRET }
  : { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET };
const key = () => { const k = Buffer.from(process.env.SOCIAL_TOKEN_KEY ?? "", "base64"); return k.length === 32 ? k : null; };

// Fails closed: no app keys or no token key = no Connect button
export const canConnect = (p: Platform) => !!(key() && app(p).id && app(p).secret);
// SOC-06: publishing is switched on per platform (SOCIAL_PUBLISH=facebook,instagram) once Meta's app review passes
export const canPublish = (p: Platform) => p !== "youtube" && canConnect(p) && (process.env.SOCIAL_PUBLISH ?? "").split(",").includes(p);

export function seal(s: string) {
  const k = key();
  if (!k) throw new Error("SOCIAL_TOKEN_KEY is not set");
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", k, iv), ct = Buffer.concat([c.update(s, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString("base64url")).join(".");
}
export function unseal(s: string) {
  try {
    const [iv, tag, ct] = s.split(".").map((x) => Buffer.from(x, "base64url")), d = createDecipheriv("aes-256-gcm", key()!, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(ct), d.final()]).toString("utf8");
  } catch { throw new SocialError("stored access can't be read (token key changed?)", true); } // owner reconnects
}

// OAuth state: random value in an httpOnly cookie that also names the business and platform; the callback must match it
export const newState = (bid: number, p: Platform) => `${randomBytes(16).toString("base64url")}.${bid}.${p}`;
export function readState(cookie: string | undefined, state: string | null) {
  if (!cookie || !state) return null;
  const [nonce, bid, p] = cookie.split("."), a = Buffer.from(nonce ?? ""), b = Buffer.from(state);
  return a.length > 0 && a.length === b.length && timingSafeEqual(a, b) && isPlatform(p) ? { bid: Number(bid), platform: p } : null;
}

export function authUrl(p: Platform, state: string) {
  const nonce = state.split(".")[0], q = new URLSearchParams({ client_id: app(p).id!, redirect_uri: REDIRECT(), state: nonce, scope: PLATFORMS[p].scope, response_type: "code" });
  if (PLATFORMS[p].via === "meta") return `https://www.facebook.com/v23.0/dialog/oauth?${q}`;
  q.set("access_type", "offline"); q.set("prompt", "consent"); // offline = a refresh token, so we can tell later if access was revoked
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

// dead = the token no longer works (expired, revoked, password changed): the owner has to reconnect
export class SocialError extends Error { constructor(msg: string, public dead = false) { super(msg); } }
async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  const j = await r.json().catch(() => ({}));
  if (r.ok && !j.error) return j;
  const msg = typeof j.error === "string" ? j.error_description ?? j.error : j.error?.message ?? `HTTP ${r.status}`;
  throw new SocialError(msg, j.error?.code === 190 || j.error === "invalid_grant" || r.status === 401);
}
const form = (o: Record<string, string>) => ({ method: "POST", body: new URLSearchParams(o) });

type Got = { externalId: string; name: string; accessToken: string; refreshToken?: string; expiresAt?: Date };
// Code → the account to store (tokens still plain here; the caller seals them)
export async function exchange(p: Platform, code: string): Promise<Got> {
  const { id, secret } = app(p);
  if (PLATFORMS[p].via === "google") {
    const t = await call<{ access_token: string; refresh_token?: string; expires_in: number }>("https://oauth2.googleapis.com/token",
      form({ code, client_id: id!, client_secret: secret!, redirect_uri: REDIRECT(), grant_type: "authorization_code" }));
    const ch = await call<{ items?: { id: string; snippet: { title: string } }[] }>("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { authorization: `Bearer ${t.access_token}` } });
    if (!ch.items?.length) throw new SocialError("This Google account has no YouTube channel.");
    return { externalId: ch.items[0].id, name: ch.items[0].snippet.title, accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: new Date(Date.now() + t.expires_in * 1000) };
  }
  const short = await call<{ access_token: string }>(`${GRAPH}/oauth/access_token?${new URLSearchParams({ client_id: id!, client_secret: secret!, redirect_uri: REDIRECT(), code })}`);
  const long = await call<{ access_token: string }>(`${GRAPH}/oauth/access_token?${new URLSearchParams({ grant_type: "fb_exchange_token", client_id: id!, client_secret: secret!, fb_exchange_token: short.access_token })}`);
  // Page tokens obtained from a long-lived user token don't expire; the daily check catches revocation
  const pages = await call<{ data: { id: string; name: string; access_token: string; instagram_business_account?: { id: string; username: string } }[] }>(
    `${GRAPH}/me/accounts?${new URLSearchParams({ fields: "id,name,access_token,instagram_business_account{id,username}", access_token: long.access_token })}`);
  // ponytail: first Page the owner granted; Meta's dialog lets them grant just one. Add a chooser if owners run several Pages.
  if (p === "facebook") {
    const pg = pages.data[0];
    if (!pg) throw new SocialError("No Facebook Page was shared. Connect again and select your Page.");
    return { externalId: pg.id, name: pg.name, accessToken: pg.access_token };
  }
  const pg = pages.data.find((x) => x.instagram_business_account);
  if (!pg) throw new SocialError("No Instagram Business account is linked to the Page you shared. Link it in Instagram settings, then connect again.");
  return { externalId: pg.instagram_business_account!.id, name: `@${pg.instagram_business_account!.username}`, accessToken: pg.access_token };
}

// SOC-02: post an image (public URL; Instagram needs JPEG) with a caption. Returns the post id.
export async function publish(a: { platform: string; externalId: string; accessToken: string }, imageUrl: string, caption: string) {
  const token = unseal(a.accessToken);
  if (a.platform === "facebook") return (await call<{ post_id?: string; id: string }>(`${GRAPH}/${a.externalId}/photos`, form({ url: imageUrl, message: caption, access_token: token }))).id;
  if (a.platform !== "instagram") throw new SocialError("Publishing isn't available for this platform.");
  // ponytail: images are usually ready at once; poll the container's status_code if Meta starts returning "not ready"
  const media = await call<{ id: string }>(`${GRAPH}/${a.externalId}/media`, form({ image_url: imageUrl, caption, access_token: token }));
  return (await call<{ id: string }>(`${GRAPH}/${a.externalId}/media_publish`, form({ creation_id: media.id, access_token: token }))).id;
}

// SOC-04: daily health check. Google tokens are refreshed; Meta page tokens are probed. Dead ones flip to "expired",
// which shows a Reconnect banner on the dashboard. Returns log lines.
export async function checkSocial() {
  const log: string[] = [];
  const list = await db.socialAccount.findMany({ where: { status: "ok" }, omit: { accessToken: false, refreshToken: false } });
  for (const a of list) {
    try {
      if (a.platform === "youtube") {
        if (!a.refreshToken) throw new SocialError("no refresh token", true);
        const { id, secret } = app("youtube");
        const t = await call<{ access_token: string; expires_in: number }>("https://oauth2.googleapis.com/token",
          form({ client_id: id!, client_secret: secret!, refresh_token: unseal(a.refreshToken), grant_type: "refresh_token" }));
        await db.socialAccount.update({ where: { id: a.id }, data: { accessToken: seal(t.access_token), expiresAt: new Date(Date.now() + t.expires_in * 1000) } });
      } else await call(`${GRAPH}/me?${new URLSearchParams({ fields: "id", access_token: unseal(a.accessToken) })}`);
    } catch (e) {
      if (e instanceof SocialError && e.dead) { await expire(a.id); log.push(`social expired account:${a.id}`); }
      else log.push(`social check failed account:${a.id}: ${(e as Error).message}`);
    }
  }
  return log;
}
export const expire = (id: number) => db.socialAccount.update({ where: { id }, data: { status: "expired" } });

// SOC-05: delete the stored tokens; Google also gets a best-effort revoke.
// ponytail: Meta revoke needs the user token, which we don't keep; the owner can remove the app in Facebook settings.
export async function disconnect(id: number) {
  const a = await db.socialAccount.delete({ where: { id }, omit: { refreshToken: false } });
  if (a.refreshToken) await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(unseal(a.refreshToken))}`, { method: "POST", signal: AbortSignal.timeout(10_000) }).catch(() => {});
}

// Meta fetches the creative itself, so it gets a short-lived signed public URL instead of the owner-only one
export const imageSig = (cid: number, exp: number) => createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`creative:${cid}:${exp}`).digest("base64url");
export function imageSigOk(cid: number, exp: number, sig: string | null) {
  if (!sig || !process.env.AUTH_SECRET || !(exp > Date.now() / 1000)) return false;
  const a = Buffer.from(imageSig(cid, exp)), b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}
