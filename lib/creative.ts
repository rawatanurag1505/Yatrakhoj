import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { hash, ridge, rng } from "@/components/Ridges";
import { istDay } from "./analytics";
import { db } from "./db";
import { UPLOAD_DIR } from "./photos";

// PROMO-06 output sizes
export const SIZES = { feed: [1080, 1080], story: [1080, 1920], link: [1200, 630] } as const;
export type Size = keyof typeof SIZES;
export const SIZE_LABEL: Record<Size, string> = { feed: "Feed post 1080 × 1080", story: "Story / WhatsApp Status 1080 × 1920", link: "Link preview 1200 × 630" };
export const CTAS = { whatsapp: "Enquire on WhatsApp", call: "Call now", book: "Book now" } as const;
// PROMO-12. ponytail: the DRD gives no numbers (open question); proposed per calendar month, IST
export const CREATIVE_QUOTA: Record<string, number> = { business: 10, premium: 30 };

// PROMO-04 inputs, stored as JSON on the campaign
export const Inputs = z.object({
  headline: z.string().trim().min(3, "Add an offer headline").max(60, "Headline is 60 characters at most"),
  price: z.number().int().min(1).max(10_000_000).optional(),
  validTill: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  highlights: z.array(z.string().trim().min(1).max(30, "Highlights are 30 characters at most")).max(3),
  cta: z.enum(["whatsapp", "call", "book"]),
  photo: z.string().regex(/^[0-9a-f-]{36}$/).optional(),
});
export type Inputs = z.infer<typeof Inputs>;
export const parseInputs = (s: string | null) => Inputs.parse(JSON.parse(s ?? "{}"));

export function fromForm(fd: FormData) {
  const s = (k: string) => String(fd.get(k) ?? "").trim();
  return Inputs.safeParse({
    headline: s("headline"), price: s("price") ? Number(s("price")) : undefined, validTill: s("validTill") || undefined,
    highlights: ["h1", "h2", "h3"].map(s).filter(Boolean), cta: s("cta") || "whatsapp", photo: s("photo") || undefined,
  });
}

// PROMO-11. ponytail: a short blocklist of claims travel ads must not make; a moderation service when volume needs it
const BLOCKED = /\b(guarantee[ds]?|100\s*%\s*(safe|sure|guaranteed)|cheapest|no\.?\s*1|number one|best in (india|the world)|vip darshan|free darshan|darshan pass|government approved|fuck|shit|bitch|chutiya|madarchod|behenchod)\b/i;
export const blocked = (i: Inputs) => BLOCKED.test([i.headline, ...i.highlights].join(" "));

export const monthStart = (now = Date.now()) => new Date(`${istDay(now).slice(0, 7)}-01T00:00:00+05:30`);
// one creative = one generation, however many sizes or downloads it has
export const quotaUsed = (businessId: number, now = Date.now()) =>
  db.campaign.count({ where: { businessId, templateId: { not: null }, status: { not: "draft" }, createdAt: { gte: monthStart(now) } } });

// Enabled, inside their schedule, for this category and plan
export const availableTemplates = (plan: string, category: string, isAdmin: boolean, now = new Date()) =>
  db.template.findMany({
    where: {
      enabled: true, OR: [{ category: null }, { category }], AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
      ...(plan !== "premium" && !isAdmin && { minPlan: "business" }),
    },
    orderBy: [{ category: "desc" }, { id: "asc" }],
  });

const fmtDate = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const priceLine = (i: Inputs) => [i.price && `From ₹${i.price.toLocaleString("en-IN")}`, i.validTill && `Valid till ${fmtDate(i.validTill)}`].filter(Boolean).join("  ·  ");
const phoneFmt = (p: string) => { const d = p.replace(/\D/g, "").slice(-10); return `+91 ${d.slice(0, 5)} ${d.slice(5)}`; };

// PROMO-08: ready-to-paste caption with the tracking link and hashtags
export function caption(b: { name: string; destination: { name: string }; category: { name: string } }, i: Inputs, url: string) {
  const tag = (s: string) => "#" + s.replace(/[^A-Za-z0-9]/g, "");
  return [i.headline, i.highlights.join(" • "), priceLine(i), `${b.name}, ${b.destination.name}`, `${CTAS[i.cta]}: ${url}`,
    [b.destination.name, b.category.name, "Uttarakhand", "YatraKhoj"].map(tag).join(" ")].filter(Boolean).join("\n\n");
}

// --- rendering ------------------------------------------------------------------------------
// Fonts ship with the app (assets/fonts, OFL) so output matches on any server. Devanagari falls back to system fonts.
const FONT = { r: path.join(process.cwd(), "assets/fonts/NotoSans_400Regular.ttf"), b: path.join(process.cwd(), "assets/fonts/NotoSans_700Bold.ttf") };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
type Layer = { input: Buffer; w: number; h: number };

// A Pango text layer wrapped to width w at px size; if it would be taller than h it is re-rendered to fit (PROMO-05 auto-fit)
async function text(s: string, o: { w: number; h: number; px: number; bold?: boolean; color?: string; spacing?: number }): Promise<Layer> {
  const t = {
    text: `<span foreground="${o.color ?? "#ffffff"}"${o.spacing ? ` letter_spacing="${Math.round(o.spacing * 1024)}"` : ""}>${esc(s)}</span>`,
    font: o.bold ? "Noto Sans Bold" : "Noto Sans", fontfile: o.bold ? FONT.b : FONT.r, width: Math.round(o.w), wrap: "word" as const, rgba: true,
  };
  let r = await sharp({ text: { ...t, dpi: Math.round(o.px * 6) } }).png().toBuffer({ resolveWithObject: true }); // 12 pt at dpi = px * 6
  if (r.info.height > o.h) r = await sharp({ text: { ...t, height: Math.round(o.h) } }).png().toBuffer({ resolveWithObject: true });
  return { input: r.data, w: r.info.width, h: r.info.height };
}
const svg = (w: number, h: number, body: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`);

type Biz = { name: string; phone: string; whatsapp: string; calls?: string; logo: string | null; destination: { name: string } };
// One layout for every template: photo (or the template colour with ridges) full bleed, shaded top and bottom,
// header with logo, name and place, then the offer stacked up from the bottom inside safe margins.
export async function renderCreative(b: Biz, t: { eyebrow: string; accent: string }, i: Inputs, size: Size, fmt: "png" | "jpg") {
  const [W, H] = SIZES[size], u = Math.min(W, H) / 1080, m = Math.round(64 * u), tw = W - 2 * m, gap = Math.round(24 * u);
  const my = size === "story" ? Math.round(220 * u) : m; // Story: keep clear of the app's own top and bottom bars
  const photo = i.photo && (await sharp(path.join(UPLOAD_DIR, `${i.photo}.webp`)).resize(W, H, { fit: "cover" }).toBuffer().catch(() => null));
  const r = rng(hash(b.name));
  const base = photo || svg(W, H, `<rect width="${W}" height="${H}" fill="${t.accent}"/>` +
    [0, 1, 2].map((k) => `<path d="${ridge(r, H * (0.42 + k * 0.12), H * 0.16, W * 1.1, H)}" fill="#000" fill-opacity="${0.12 + k * 0.08}"/>`).join(""));
  const layers: { input: Buffer; left: number; top: number; blend?: "dest-in" }[] = [{
    input: svg(W, H, `<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0.3" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.85"/></linearGradient>
      <linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.6"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient></defs>
      <rect width="${W}" height="${H}" fill="url(#b)"/><rect width="${W}" height="${Math.round(Math.min(H * 0.3, 360 * u))}" fill="url(#t)"/>`), left: 0, top: 0,
  }];
  const at = (l: Layer, left: number, top: number) => layers.push({ input: l.input, left: Math.round(left), top: Math.round(top) });

  // header: logo or initials, business name and place; YatraKhoj branding on the right
  const s = Math.round(104 * u), rx = Math.round(s * 0.22);
  const logo = b.logo && (await sharp(path.join(UPLOAD_DIR, `${b.logo}.webp`)).resize(s, s, { fit: "cover" })
    .composite([{ input: svg(s, s, `<rect width="${s}" height="${s}" rx="${rx}" fill="#fff"/>`), blend: "dest-in" }]).png().toBuffer().catch(() => null));
  if (logo) layers.push({ input: logo, left: m, top: my });
  else {
    layers.push({ input: svg(s, s, `<rect width="${s}" height="${s}" rx="${rx}" fill="${t.accent}" stroke="#fff" stroke-opacity="0.6" stroke-width="${Math.max(2, 3 * u)}"/>`), left: m, top: my });
    const ini = await text(b.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase(), { w: s, h: s, px: 40 * u, bold: true });
    at(ini, m + (s - ini.w) / 2, my + (s - ini.h) / 2);
  }
  const brand = await text("YatraKhoj", { w: 260 * u, h: 60 * u, px: 28 * u, bold: true });
  at(brand, W - m - brand.w, my);
  const hw = tw - s - gap - brand.w - gap;
  const name = await text(b.name, { w: hw, h: 96 * u, px: 36 * u, bold: true });
  const place = await text(`${b.destination.name}, Uttarakhand`, { w: hw, h: 40 * u, px: 24 * u, color: "#e6e6e6" });
  const hy = my + Math.max(0, (s - name.h - place.h) / 2);
  at(name, m + s + gap, hy); at(place, m + s + gap, hy + name.h);

  // offer block, bottom up
  let y = H - my;
  const cta = await text(`${CTAS[i.cta]}  ·  ${phoneFmt(i.cta === "whatsapp" || (i.cta === "book" && b.calls === "none") ? b.whatsapp : b.phone)}`, { w: tw - 64 * u, h: 60 * u, px: 30 * u, bold: true });
  const ph = cta.h + Math.round(36 * u), pw = cta.w + Math.round(64 * u);
  y -= ph;
  layers.push({ input: svg(pw, ph, `<rect width="${pw}" height="${ph}" rx="${ph / 2}" fill="#25a55f"/>`), left: m, top: Math.round(y) });
  at(cta, m + (pw - cta.w) / 2, y + (ph - cta.h) / 2);
  for (const [str, o] of [
    [priceLine(i), { px: 34 * u, bold: true, h: 100 * u }],
    [i.highlights.join("  •  "), { px: 30 * u, h: 100 * u, color: "#efefef" }],
    [i.headline, { px: 80 * u, bold: true, h: Math.min(320 * u, H * 0.3) }],
  ] as const) {
    if (!str) continue;
    const l = await text(str, { w: tw, ...o });
    y -= (str === i.headline ? gap * 1.6 : gap) + l.h; at(l, m, y); // headline glyph boxes have no descender space
  }
  const eb = await text(t.eyebrow, { w: tw, h: 50 * u, px: 24 * u, bold: true, spacing: 3 * u });
  const eh = eb.h + Math.round(20 * u), ew = eb.w + Math.round(40 * u);
  y -= gap + eh;
  layers.push({ input: svg(ew, eh, `<rect width="${ew}" height="${eh}" rx="${Math.round(8 * u)}" fill="${t.accent}"/>`), left: m, top: Math.round(y) });
  at(eb, m + (ew - eb.w) / 2, y + (eh - eb.h) / 2);

  const img = sharp(photo || base).resize(W, H).composite(layers);
  return fmt === "jpg" ? img.jpeg({ quality: 88, mozjpeg: true }).toBuffer() : img.png().toBuffer();
}
