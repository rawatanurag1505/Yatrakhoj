// 6.15 Travel content. Body is plain text, rendered as React and never as HTML. Blank line = new block:
//   "## Heading"; "### Subheading"
//   lines starting "- " = bullet list; lines starting "1. " = numbered list; lines starting "|" = table (first row is the header)
//   "> note" = highlighted note; **bold**; [link text](/page or https://...)
// ponytail: no rich-text editor; the text format below covers what an article needs. A future publishedAt is the schedule (CMS-05).
import { db } from "./db";

// CMS-02 content types. "Static page" (ADM-07) stays out of the article list and is linked from the footer.
export const PAGE_KIND = "Static page";
export const KINDS = ["Travel guide", "Destination guide", "Trek guide", "How to reach", "Best hotels", "Best homestays", "Taxi guide", "Seasonal guide", "Yatra update", "Local culture", "Food guide", "Safety information", PAGE_KIND];

export const STATUSES = { draft: "Draft (hidden)", review: "In review (hidden)", published: "Published" } as const;
export type PostStatus = keyof typeof STATUSES;
const list = (s: string, max: number) => [...new Set(s.split(",").map((x) => x.trim().slice(0, 80)).filter(Boolean))].slice(0, max).join(",");

export type Block = { h: boolean; text: string };
export const blocks = (body: string): Block[] =>
  body.replace(/\r\n/g, "\n").split(/\n{2,}/).map((s) => s.trim()).filter(Boolean).map((s) => (s.startsWith("## ") ? { h: true, text: s.slice(3).trim() } : { h: false, text: s }));

// Devanagari titles produce an empty ASCII slug, so Hindi posts get the English slug + "-hi" unless one is typed
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

export const visible = (now = new Date()) => ({ status: "published", publishedAt: { lte: now } });
const live = (p: { status: string; publishedAt: Date | null } | null, now: Date) => !!p && p.status === "published" && !!p.publishedAt && p.publishedAt <= now;

export type PostInput = { title: string; slug: string; excerpt: string; body: string; destinationId: number | null; status: PostStatus; publishedAt: Date | null; kind?: string; tags?: string; seoTitle?: string | null; related?: string; image?: string; metaDescription?: string | null; keywords?: string; h1?: string | null; imageAlt?: string; schemaType?: string; schemaExtra?: string; faqs?: string };

// Creates or edits. Every edit that changes the text first keeps the old text as a revision (CMS-06). Returns null if the slug is taken.
export async function savePost(id: number | null, p: PostInput, editorId: number, extra?: { lang: "en" | "hi"; translationOfId: number | null }) {
  const slug = slugify(p.slug);
  if (!slug || !p.title.trim() || !p.body.trim()) return null;
  const clash = await db.post.findUnique({ where: { slug } });
  if (clash && clash.id !== id) return null;
  const seo = {
    ...(p.metaDescription !== undefined && { metaDescription: p.metaDescription?.trim().slice(0, 300) || null }),
    ...(p.keywords !== undefined && { keywords: list(p.keywords, 15) }),
    ...(p.h1 !== undefined && { h1: p.h1?.trim().slice(0, 120) || null }),
    ...(p.imageAlt !== undefined && { imageAlt: p.imageAlt.trim().slice(0, 125) }),
    ...(p.schemaType !== undefined && { schemaType: SCHEMA_TYPES.includes(p.schemaType) ? p.schemaType : "Article" }),
    ...(p.schemaExtra !== undefined && { schemaExtra: schemaExtraProblem(p.schemaExtra) ? "" : p.schemaExtra.trim().slice(0, 20000) }),
    ...(p.faqs !== undefined && { faqs: cleanFaqs(p.faqs) }),
  };
  const data = { ...p, ...seo, kind: p.kind && KINDS.includes(p.kind) ? p.kind : undefined, ...(p.tags !== undefined && { tags: list(p.tags, 10) }), ...(p.related !== undefined && { related: list(p.related, 6) }), slug, title: p.title.trim().slice(0, 120), excerpt: p.excerpt.trim().slice(0, 500), publishedAt: p.status === "published" ? (p.publishedAt ?? new Date()) : p.publishedAt };
  if (!id) return db.post.create({ data: { ...data, lang: extra?.lang ?? "en", translationOfId: extra?.translationOfId ?? null, authorId: editorId } });
  const old = await db.post.findUniqueOrThrow({ where: { id } });
  if (old.title !== data.title || old.excerpt !== data.excerpt || old.body !== data.body)
    await db.postRevision.create({ data: { postId: id, title: old.title, excerpt: old.excerpt, body: old.body, editedBy: editorId } });
  return db.post.update({ where: { id }, data });
}

// Restoring is itself an edit, so it can be undone from the history too
export async function restoreRevision(revisionId: number, editorId: number) {
  const r = await db.postRevision.findUnique({ where: { id: revisionId }, include: { post: true } });
  if (!r) return null;
  return savePost(r.postId, { title: r.title, slug: r.post.slug, excerpt: r.excerpt, body: r.body, destinationId: r.post.destinationId, status: r.post.status as PostStatus, kind: r.post.kind, publishedAt: r.post.publishedAt }, editorId);
}

// CMS-07: a Hindi draft linked to an English post, starting from the English text for the translator to replace
export async function startHindi(englishId: number, editorId: number) {
  const en = await db.post.findUnique({ where: { id: englishId }, include: { translation: true } });
  if (!en || en.lang !== "en" || en.translation) return null;
  let slug = `${en.slug}-hi`.slice(0, 80);
  if (await db.post.findUnique({ where: { slug } })) slug += "-" + Date.now().toString(36);
  return savePost(null, { title: en.title, slug, excerpt: en.excerpt, body: en.body, faqs: en.faqs, schemaType: en.schemaType, destinationId: en.destinationId, kind: en.kind, status: "draft", publishedAt: null }, editorId, { lang: "hi", translationOfId: en.id });
}

// What the blog index shows: one entry per article, in the reader's language when a published version exists (CMS-07)
export async function indexFor(lang: "en" | "hi", now = new Date(), kind?: string) {
  const posts = await db.post.findMany({ where: { ...visible(now), kind: kind ?? { not: PAGE_KIND } }, include: { destination: true, translation: true }, orderBy: { publishedAt: "desc" } });
  return posts.flatMap((p) => {
    if (p.lang === "hi") return lang === "hi" && !p.translationOfId ? [p] : []; // linked Hindi posts appear through their English original
    const hi = live(p.translation, now) ? p.translation : null;
    return lang === "hi" && hi ? [{ ...hi, destination: p.destination }] : [p];
  });
}

// The other-language version of a post, if it is live: for the language link and hreflang (SEO-13)
export async function counterpart(post: { id: number; lang: string; translationOfId: number | null }, now = new Date()) {
  const where = post.lang === "en" ? { translationOfId: post.id } : post.translationOfId ? { id: post.translationOfId } : null;
  return where ? db.post.findFirst({ where: { ...where, ...visible(now) } }) : null;
}

export type Node =
  | { t: "h2" | "h3" | "p" | "quote"; text: string }
  | { t: "ul" | "ol"; items: string[] }
  | { t: "table"; head: string[]; rows: string[][] }
  | { t: "img"; src: string; alt: string };

const cells = (l: string) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

// a picture on its own line: ![what it shows](/media/<id>.webp). Only files uploaded here are accepted, never another site's picture.
export const IMG = /^!\[([^\]]*)\]\((\/media\/[\w-]+\.webp)\)$/;

export function parseBody(body: string): Node[] {
  return body.replace(/\r\n/g, "\n").split(/\n{2,}/).map((s) => s.trim()).filter(Boolean).map((b): Node => {
    const lines = b.split("\n").map((l) => l.trim()).filter(Boolean);
    const im = b.match(IMG);
    if (im) return { t: "img", alt: im[1].trim(), src: im[2] };
    if (b.startsWith("### ")) return { t: "h3", text: b.slice(4).trim() };
    if (b.startsWith("## ")) return { t: "h2", text: b.slice(3).trim() };
    if (lines.every((l) => /^[-*] /.test(l))) return { t: "ul", items: lines.map((l) => l.slice(2).trim()) };
    if (lines.every((l) => /^\d+[.)] /.test(l))) return { t: "ol", items: lines.map((l) => l.replace(/^\d+[.)] /, "").trim()) };
    if (lines.length > 1 && lines.every((l) => l.startsWith("|"))) {
      const rows = lines.filter((l) => !/^\|[\s:|-]+\|?$/.test(l)).map(cells);
      return { t: "table", head: rows[0], rows: rows.slice(1) };
    }
    if (lines.every((l) => l.startsWith(">"))) return { t: "quote", text: lines.map((l) => l.replace(/^>\s?/, "")).join("\n") };
    return { t: "p", text: b };
  });
}

// links: our own pages, or http(s)/mailto/tel; anything else (javascript: and so on) is shown as plain text
export const safeHref = (u: string) => (/^(\/(?!\/)|https?:\/\/|mailto:|tel:)/i.test(u) ? u : null);
export type Piece = { text: string; bold?: boolean; href?: string };
export function inline(text: string): Piece[] {
  const out: Piece[] = [];
  let last = 0;
  for (const m of text.matchAll(/\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push(...inline(m[1]).map((x) => ({ ...x, bold: true }))); // bold may wrap a link
    else { const href = safeHref(m[3]); out.push(href ? { text: m[2], href } : { text: m[2] }); }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
export const plain = (text: string) => inline(text).map((x) => x.text).join("");

export const readMinutes = (body: string) => Math.max(1, Math.round(plain(body).split(/\s+/).filter(Boolean).length / 200));

// The FAQ list is its own field: JSON [{q, a}], answers may use **bold** and [links](/page). Anything malformed is dropped, never thrown.
export type Faq = { q: string; a: string };
export function parseFaqs(json: string): Faq[] {
  try {
    const v: unknown = JSON.parse(json || "[]");
    return Array.isArray(v) ? v.flatMap((x) => (x && typeof x.q === "string" && typeof x.a === "string" && x.q.trim() && x.a.trim() ? [{ q: x.q.trim().slice(0, 200), a: x.a.trim().slice(0, 1500) }] : [])).slice(0, 20) : [];
  } catch { return []; }
}
export const cleanFaqs = (json: string) => { const f = parseFaqs(json); return f.length ? JSON.stringify(f) : ""; };

export const SCHEMA_TYPES = ["Article", "BlogPosting", "NewsArticle"];
// extra JSON-LD pasted by an admin: must be one JSON object (or a list of them) with an @type, and not huge
export function schemaExtraProblem(s: string) {
  if (!s.trim()) return null;
  if (s.length > 20000) return "The extra schema is too long (20,000 characters at most).";
  try {
    const v: unknown = JSON.parse(s), all = Array.isArray(v) ? v : [v];
    return all.length && all.length <= 10 && all.every((x) => x && typeof x === "object" && !Array.isArray(x) && "@type" in x) ? null : "Each extra schema block must be a JSON object with an @type.";
  } catch { return "The extra schema is not valid JSON."; }
}
export const schemaExtraBlocks = (s: string): object[] => { if (schemaExtraProblem(s) || !s.trim()) return []; const v = JSON.parse(s); return Array.isArray(v) ? v : [v]; };
