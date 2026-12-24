// 6.15 Travel content. Body is plain text, rendered as React and never as HTML. Blank line = new block:
//   "# H1" to "###### H6"
//   lines starting "- " = bullet list; lines starting "1. " = numbered list; lines starting "|" = table (first row is the header)
//   "> note" = highlighted note; **bold**; [link text](/page or https://...)
// ponytail: no rich-text editor; the text format below covers what an article needs. A future publishedAt is the schedule (CMS-05).
import { db } from "./db";
import { istDay } from "./ist";

// CMS-02 content types. "Static page" (ADM-07) stays out of the article list and is linked from the footer.
export const PAGE_KIND = "Static page";
// Content types are free text; these are only the suggestions offered before any article uses another one
export const KINDS = ["Travel guide", "Destination guide", "Trek guide", "How to reach", "Best hotels", "Best homestays", "Taxi guide", "Seasonal guide", "Yatra update", "Local culture", "Food guide", "Safety information", PAGE_KIND];

export const STATUSES = { draft: "Draft (hidden)", review: "In review (hidden)", published: "Published" } as const;
export type PostStatus = keyof typeof STATUSES;
const list = (s: string, max: number) => [...new Set(s.split(",").map((x) => x.trim().slice(0, 80)).filter(Boolean))].slice(0, max).join(",");

export type Block = { h: boolean; text: string };
export const blocks = (body: string): Block[] =>
  body.replace(/\r\n/g, "\n").split(/\n{2,}/).map((s) => s.trim()).filter(Boolean).map((s) => (s.startsWith("## ") ? { h: true, text: s.slice(3).trim() } : { h: false, text: s }));

// Devanagari titles produce an empty ASCII slug, so Hindi posts get the English slug + "-hi" unless one is typed
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

// The publish date box starts at today, so today means "when it goes out" (stored as nothing), not a date to hold a draft to
export const chosenDay = (v: string, now = Date.now()) => (/^\d{4}-\d{2}-\d{2}$/.test(v) && v !== istDay(now) ? new Date(`${v}T00:00:00+05:30`) : null);

export const visible = (now = new Date()) => ({ status: "published", publishedAt: { lte: now } });
const live = (p: { status: string; publishedAt: Date | null } | null, now: Date) => !!p && p.status === "published" && !!p.publishedAt && p.publishedAt <= now;

export type PostInput = { title: string; slug: string; excerpt: string; body: string; destinationId: number | null; status: PostStatus; publishedAt: Date | null; kind?: string; tags?: string; seoTitle?: string | null; related?: string; image?: string; bylineId?: number | null; metaDescription?: string | null; keywords?: string; h1?: string | null; imageAlt?: string; schemaType?: string; schemaExtra?: string; faqs?: string };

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
  // a content type typed in any letter case joins the existing one ("trek guide" -> "Trek guide")
  const typed = p.kind?.replace(/\s+/g, " ").trim().slice(0, 40);
  const kind = typed ? (typed.toLowerCase() === PAGE_KIND.toLowerCase() ? PAGE_KIND : (await db.post.findFirst({ where: { kind: { equals: typed, mode: "insensitive" } }, select: { kind: true } }))?.kind ?? typed) : undefined;
  const data = { ...p, ...seo, kind, ...(p.tags !== undefined && { tags: list(p.tags, 10) }), ...(p.related !== undefined && { related: list(p.related, 6) }), slug, title: p.title.trim().slice(0, 120), excerpt: p.excerpt.trim().slice(0, 500), publishedAt: p.status === "published" ? (p.publishedAt ?? new Date()) : p.publishedAt };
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
  return savePost(null, { title: en.title, slug, excerpt: en.excerpt, body: en.body, faqs: en.faqs, bylineId: en.bylineId, schemaType: en.schemaType, destinationId: en.destinationId, kind: en.kind, status: "draft", publishedAt: null }, editorId, { lang: "hi", translationOfId: en.id });
}

// What the blog index shows: one entry per article, in the reader's language when a published version exists (CMS-07)
export async function indexFor(lang: "en" | "hi", now = new Date(), kind?: string) {
  const posts = await db.post.findMany({ where: { ...visible(now), kind: kind ?? { not: PAGE_KIND } }, include: { destination: true, translation: true }, orderBy: [{ publishedAt: "desc" }, { id: "desc" }] });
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
  | { t: "p" | "quote"; text: string; align?: Align }
  | { t: "h"; level: 1 | 2 | 3 | 4 | 5 | 6; text: string; align?: Align }
  | { t: "ul" | "ol"; items: string[] }
  | { t: "table"; head: string[]; rows: string[][] }
  | { t: "img"; src: string; alt: string; caption: string }
  | { t: "hr" };
export type Align = "center" | "right" | "justify";

const cells = (l: string) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

// a picture on its own line: ![what it shows](/media/<id>.webp "optional caption"): the description is the alt text, the caption is shown under it. Only files uploaded here are accepted, never another site's picture.
export const IMG = /^!\[([^\]]*)\]\((\/media\/[\w-]+\.webp)(?: "([^"]*)")?\)$/;

export function parseBody(body: string): Node[] {
  return body.replace(/\r\n/g, "\n").split(/\n{2,}/).map((s) => s.trim()).filter(Boolean).map((raw): Node => {
    // "{center}" / "{right}" / "{justify}" in front of a paragraph or heading aligns it
    const al = raw.match(/^\{(center|right|justify)\}\s*/), b = al ? raw.slice(al[0].length) : raw, align = al ? (al[1] as Align) : undefined;
    if (/^-{3,}$/.test(b)) return { t: "hr" };
    const lines = b.split("\n").map((l) => l.trim()).filter(Boolean);
    const im = b.match(IMG);
    if (im) return { t: "img", alt: im[1].trim(), src: im[2], caption: im[3] ?? "" };
    const hd = b.match(/^(#{1,6}) ([\s\S]+)$/);
    if (hd) return { t: "h", level: hd[1].length as 1 | 2 | 3 | 4 | 5 | 6, text: hd[2].trim(), align };
    if (lines.every((l) => /^[-*] /.test(l))) return { t: "ul", items: lines.map((l) => l.slice(2).trim()) };
    if (lines.every((l) => /^\d+[.)] /.test(l))) return { t: "ol", items: lines.map((l) => l.replace(/^\d+[.)] /, "").trim()) };
    if (lines.length > 1 && lines.every((l) => l.startsWith("|"))) {
      const rows = lines.filter((l) => !/^\|[\s:|-]+\|?$/.test(l)).map(cells);
      return { t: "table", head: rows[0], rows: rows.slice(1) };
    }
    if (lines.every((l) => l.startsWith(">"))) return { t: "quote", text: lines.map((l) => l.replace(/^>\s?/, "")).join("\n") };
    return { t: "p", text: b, align };
  });
}

// links: our own pages, or http(s)/mailto/tel; anything else (javascript: and so on) is shown as plain text
export const safeHref = (u: string) => (/^(\/(?!\/)|https?:\/\/|mailto:|tel:)/i.test(u) ? u : null);
// Text styles. Only these named sizes/fonts and 6-digit colours are accepted, so a pasted style can never reach the page as anything else.
export const SIZES: Record<string, string> = { sm: "0.875em", lg: "1.25em", xl: "1.5em", xxl: "2em" };
export const FONTS: Record<string, string> = { serif: 'Georgia, "Times New Roman", serif', mono: 'ui-monospace, Menlo, Consolas, "Courier New", monospace' };
const FONT_OF: Record<string, string> = { georgia: "serif", "times new roman": "serif", times: "serif", cambria: "serif", garamond: "serif", serif: "serif", "courier new": "mono", courier: "mono", consolas: "mono", menlo: "mono", "ui-monospace": "mono", monospace: "mono" };
export const fontKey = (css: string) => FONT_OF[css.split(",")[0].replace(/["']/g, "").trim().toLowerCase()];
export const sizeKey = (css: string) => Object.keys(SIZES).find((k) => SIZES[k] === css.trim());
// a colour from a paste ("rgb(1, 2, 3)" or "#abc") as #rrggbb; plain black and white are the page's own colours, so they are not kept
export function hexColor(c: string): string | undefined {
  const t = c.trim().toLowerCase(), rgb = t.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  const h = rgb ? "#" + [1, 2, 3].map((i) => Math.min(255, +rgb[i]).toString(16).padStart(2, "0")).join("") : /^#[0-9a-f]{3}$/.test(t) ? "#" + [...t.slice(1)].map((x) => x + x).join("") : /^#[0-9a-f]{6}$/.test(t) ? t : undefined;
  return h === "#000000" || h === "#ffffff" ? undefined : h;
}
const COLOR = /^#[0-9a-f]{6}$/i;

export type Piece = { text: string; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean; href?: string; size?: string; font?: string; color?: string; bg?: string };

// Inline text: **bold**, _italic_, ++underline++, ~~strike~~, [link](url), {size=lg|font=serif|color=#b45309|bg=#fef08a}styled{/}. Each may wrap the others.
export function inline(text: string): Piece[] {
  const out: Piece[] = [];
  const re = /\{((?:[a-z]+=[^{}|]+)(?:\|[a-z]+=[^{}|]+)*)\}([\s\S]+?)\{\/\}|\*\*(.+?)\*\*|\+\+(?=\S)(.+?)\+\+|_(?=\S)(.+?)_(?!\w)|~~(.+?)~~|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    // a "_" in the middle of a word (snake_case, a pasted web address) is not italic
    if (m[5] !== undefined && m.index > 0 && /\w/.test(text[m.index - 1])) { re.lastIndex = m.index + 1; continue; }
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    const wrap = (inner: string, add: Partial<Piece>) => out.push(...inline(inner).map((x) => ({ ...add, ...x })));
    if (m[2] !== undefined) {
      const add: Partial<Piece> = {};
      for (const kv of m[1].split("|")) {
        const [k, v] = kv.split("=");
        if (k === "size" && SIZES[v]) add.size = v; else if (k === "font" && FONTS[v]) add.font = v;
        else if (k === "color" && COLOR.test(v)) add.color = v.toLowerCase(); else if (k === "bg" && COLOR.test(v)) add.bg = v.toLowerCase();
      }
      wrap(m[2], add);
    } else if (m[3] !== undefined) wrap(m[3], { bold: true });
    else if (m[4] !== undefined) wrap(m[4], { underline: true });
    else if (m[5] !== undefined) wrap(m[5], { italic: true });
    else if (m[6] !== undefined) wrap(m[6], { strike: true });
    else { const href = safeHref(m[8]); out.push(href ? { text: m[7], href } : { text: m[7] }); }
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

// Autosave of a post that isn't published: nothing has to be complete yet, so a missing title or slug gets a stand-in
// that the editor shows as empty. Only ever creates drafts or writes over a draft, so a live article can't change.
export const UNTITLED = "Untitled draft";
export const standInSlug = (slug: string) => /^draft-[a-z0-9]{8,}$/.test(slug);
export async function saveDraft(id: number | null, f: Record<string, string>, editorId: number, first: boolean) {
  // f.version: the post as this editor last saw it, so an older tab or device can't write over a newer save.
  // f.lost: [title, summary, text] of an autosave whose answer never arrived; if that is what is stored, it was ours.
  const g = (k: string) => f[k] ?? "", title = g("title").trim().slice(0, 120);
  const old = id ? await db.post.findUnique({ where: { id } }) : null;
  if (id ? old?.status !== "draft" : !title && !g("body").trim() && !g("excerpt").trim()) return null;
  if (old && g("version") && g("version") !== old.updatedAt.toISOString()
    && g("lost") !== JSON.stringify([old.title === UNTITLED ? "" : old.title, old.excerpt, old.body].map((x) => x.replace(/\r\n/g, "\n")))) return null;
  let slug = slugify(g("slug"));
  if (slug && (await db.post.findFirst({ where: { slug, ...(id && { id: { not: id } }) }, select: { id: true } }))) slug = "";
  // an emptied slug box keeps the address the draft already had
  if (!slug) slug = old?.slug ?? `draft-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const bylineId = Number(g("bylineId")) || null, destinationId = Number(g("destinationId")) || null;
  const data = {
    title: title || UNTITLED, slug, excerpt: g("excerpt").slice(0, 500), body: g("body"),
    kind: g("kind").trim().slice(0, 40) || old?.kind || "Travel guide",
    tags: list(g("tags"), 10), related: list(g("related"), 6), keywords: list(g("keywords"), 15),
    seoTitle: g("seoTitle").slice(0, 70) || null, metaDescription: g("metaDescription").slice(0, 300) || null,
    h1: g("h1").slice(0, 120) || null, imageAlt: g("imageAlt").slice(0, 125),
    schemaType: SCHEMA_TYPES.includes(g("schemaType")) ? g("schemaType") : "Article",
    schemaExtra: g("schemaExtra").slice(0, 20000), // kept as typed, even half-written; Save checks it
    faqs: cleanFaqs(g("faqs")), publishedAt: chosenDay(g("publishedAt")),
    bylineId: bylineId && (await db.author.findUnique({ where: { id: bylineId }, select: { id: true } })) ? bylineId : null,
    destinationId: destinationId && (await db.destination.findUnique({ where: { id: destinationId }, select: { id: true } })) ? destinationId : null,
  };
  if (!old) return db.post.create({ data: { ...data, status: "draft", lang: "en", authorId: editorId } });
  // the text as it was before this sitting stays in History, in case it is wiped by mistake
  if (first && (old.title !== data.title || old.excerpt !== data.excerpt || old.body !== data.body))
    await db.postRevision.create({ data: { postId: old.id, title: old.title, excerpt: old.excerpt, body: old.body, editedBy: editorId } });
  return db.post.update({ where: { id: old.id, status: "draft", updatedAt: old.updatedAt }, data }).catch((e) => {
    if (e?.code === "P2025") return null; // published, changed or deleted meanwhile
    throw e;
  });
}
