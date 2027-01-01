// Site settings an admin can change without a deploy, kept in Setting rows under "site.". Keys and passwords are never
// stored here: those stay in the server's environment (/admin/settings only shows whether each service is set up).
import { cache } from "react";
import { z } from "zod";
import { NETWORKS, parseLinks, type Links } from "./authors";
import { db } from "./db";
import { mailOn, sendEmail } from "./email";
import { notifyUsers } from "./inbox";
import { limit } from "./limit";

export const DEFAULT_TITLE = "YatraKhoj - हर यात्रा की सही खोज";
export const DEFAULT_DESCRIPTION = "Find trusted local stays, taxis, treks and guides in the Himalayas";
export const ALERTS = [["support", "Owner support requests and replies"], ["message", "Contact form messages"], ["comment", "New blog comments"], ["listing", "Listings, changes and claims waiting for approval"], ["payment", "Payments received but not applied"]] as const;
export type Alert = (typeof ALERTS)[number][0];

// The layout calls this on every page, so a database error gives the defaults instead of breaking the page.
export const siteSettings = cache(async () => {
  const rows = await db.setting.findMany({ where: { key: { startsWith: "site." } } }).catch((e) => { console.error("settings not read", e); return []; });
  const get = (k: string) => rows.find((r) => r.key === `site.${k}`)?.value ?? "";
  return {
    phone: get("phone"), whatsapp: get("whatsapp"), address: get("address"), links: parseLinks(get("links")) as Links,
    title: get("title"), description: get("description"), google: get("google"), ga: get("ga"), clarity: get("clarity"),
    alertEmail: get("alertEmail"), off: ALERTS.map(([k]) => k).filter((k) => get(`alert.${k}`) === "off"),
  };
});

type Rule = (v: string) => { value: string } | { error: string };
const text = (max: number, label: string): Rule => (v) => (v.length <= max ? { value: v } : { error: `${label} is at most ${max} characters.` });
const match = (re: RegExp, error: string): Rule => (v) => (re.test(v) ? { value: v } : { error });
const RULES: Record<string, Rule> = {
  phone: match(/^\+?[0-9 -]{6,20}$/, "The phone number can only have digits, spaces, dashes and a leading +."),
  whatsapp: (v) => { const d = v.replace(/[^0-9]/g, ""), n = d.length === 10 ? `91${d}` : d; return /^91[6-9]\d{9}$/.test(n) ? { value: n } : { error: "WhatsApp is a 10-digit Indian mobile number." }; },
  address: text(200, "The address"),
  title: text(70, "The title"),
  description: text(200, "The description"),
  google: match(/^[\w-]{10,100}$/, "Paste only the verification code, not the whole meta tag."),
  ga: match(/^(G|GTM)-[A-Z0-9]+$/, "Enter a measurement ID (G-XXXXXXXXXX) or a Tag Manager container (GTM-XXXXXXX)."),
  clarity: match(/^[a-z0-9]{6,20}$/, "A Clarity project ID is only small letters and digits."),
  alertEmail: (v) => (z.string().email().max(120).safeParse(v).success ? { value: v } : { error: "That email address doesn't look right." }),
  ...Object.fromEntries(ALERTS.map(([k]) => [`alert.${k}`, match(/^off$/, "Unknown choice.")])),
  links: (v) => ({ value: v }), // checked per network below
};

// Only the keys given are changed; an empty value removes the row, which brings the default back. Nothing is written if any value is refused.
export async function saveSettings(input: Record<string, string>): Promise<string | null> {
  const out: [string, string][] = [];
  for (const [k, raw] of Object.entries(input)) {
    const rule = RULES[k];
    if (!rule) return "Unknown setting.";
    let v = raw.trim();
    if (k === "links") {
      const given = JSON.parse(v || "{}") as Record<string, string>, kept = parseLinks(v);
      const bad = NETWORKS.find(([n]) => given[n]?.trim() && !kept[n]);
      if (bad) return `The ${bad[1]} address must start with https://.`;
      v = Object.keys(kept).length ? JSON.stringify(kept) : "";
    } else if (v) {
      const r = rule(v);
      if ("error" in r) return r.error;
      v = r.value;
    }
    out.push([`site.${k}`, v]);
  }
  await db.$transaction(out.map(([key, value]) => value
    ? db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
    : db.setting.deleteMany({ where: { key } })));
  return null;
}

// In-app alert to the site's admins, copied to the alert email if one is set. A failed alert never breaks what caused it.
// ponytail: full admins only; add custom roles that hold the matching area if someone else starts handling these
export async function tellAdmins(kind: Alert, message: string, href: string) {
  try {
    const s = await siteSettings();
    if (s.off.includes(kind)) return;
    await notifyUsers((await db.user.findMany({ where: { isAdmin: true, blocked: false }, select: { id: true } })).map((a) => a.id), message, href);
    // one cap for all alerts, so a flood of contact messages can't become a flood of mail
    if (s.alertEmail && mailOn() && (await limit("alert-email", 20, 3600_000)))
      // not awaited: a slow mail service must not hold up the form that caused the alert
      void sendEmail(s.alertEmail, "YatraKhoj alert", `${message}\n\n${process.env.SITE_URL ?? "http://localhost:3000"}${href}`).catch((e) => console.error("admin alert email failed", e));
  } catch (e) { console.error("admin alert failed", e); }
}
