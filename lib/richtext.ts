// The visual editor (components/RichEditor.tsx) edits a TipTap document; what is stored is still the plain text format of lib/blog.ts,
// so the article page, the Hindi versions and the history all keep working. These two functions convert between the two.
// ponytail: the text format has no escapes, so typing a literal "**x**" or a line starting "- " in the visual editor comes back as formatting.
import { FONTS, fontKey, hexColor, IMG, inline, parseBody, safeHref, SIZES, sizeKey, type Node, type Piece } from "./blog";

export type J = { type: string; text?: string; attrs?: Record<string, unknown>; marks?: { type: string; attrs?: Record<string, unknown> }[]; content?: J[] };

const one = (s: string) => s.replace(/\s*\n\s*/g, " ").trim();

// whitespace stays outside the markers ("**bold **x" would not parse)
const around = (s: string, f: (x: string) => string) => s.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_, a, b, c) => a + f(b) + c);
function text(n: J): string {
  if (n.type === "hardBreak") return "\n";
  if (n.type !== "text") return (n.content ?? []).map(text).join("");
  let t = n.text ?? "";
  if (!t.trim()) return t;
  const marks = n.marks ?? [], has = (x: string) => marks.find((m) => m.type === x);
  const href = safeHref(String(has("link")?.attrs?.href ?? ""));
  if (href) t = around(t, (x) => `[${x}](${href})`);
  if (has("strike")) t = around(t, (x) => `~~${x}~~`);
  if (has("underline")) t = around(t, (x) => `++${x}++`);
  if (has("italic")) t = around(t, (x) => `_${x}_`);
  if (has("bold")) t = around(t, (x) => `**${x}**`);
  const ts = has("textStyle")?.attrs ?? {};
  const st = [["size", sizeKey(String(ts.fontSize ?? ""))], ["font", fontKey(String(ts.fontFamily ?? ""))], ["color", hexColor(String(ts.color ?? ""))], ["bg", hexColor(String(ts.backgroundColor ?? ""))]].filter(([, v]) => v).map(([k, v]) => `${k}=${v}`);
  return st.length ? around(t, (x) => `{${st.join("|")}}${x}{/}`) : t;
}
const para = (n: J) => (n.content ?? []).map(text).join("");
const items = (n: J) => (n.content ?? []).map((li) => one((li.content ?? []).map(para).join(" "))).filter(Boolean);
const cell = (c: J) => one((c.content ?? []).map(para).join(" ")).replace(/\|/g, "/");

export function docToText(doc: J): string {
  const out: string[] = [];
  for (const n of doc.content ?? []) {
    let t = "";
    const al = ["center", "right", "justify"].includes(String(n.attrs?.textAlign)) ? `{${n.attrs?.textAlign}}` : "";
    if (n.type === "paragraph") t = para(n).trim() && al + para(n).trim();
    else if (n.type === "heading") t = `${al}${Number(n.attrs?.level) === 3 ? "###" : "##"} ${one(para(n))}`;
    else if (n.type === "horizontalRule") { out.push("---"); continue; }
    else if (n.type === "bulletList") t = items(n).map((x) => `- ${x}`).join("\n");
    else if (n.type === "orderedList") t = items(n).map((x, i) => `${i + 1}. ${x}`).join("\n");
    else if (n.type === "image") { const cap = String(n.attrs?.title ?? "").replace(/["\n]/g, " ").trim(), m = `![${String(n.attrs?.alt ?? "").replace(/[\[\]\n]/g, " ").trim()}](${n.attrs?.src}${cap ? ` "${cap}"` : ""})`; t = IMG.test(m) ? m : ""; } // another site's picture is dropped
    else if (n.type === "blockquote") t = (n.content ?? []).map(para).join("\n").split("\n").map((l) => `> ${l.trim()}`).join("\n");
    else if (n.type === "table") {
      const rows = (n.content ?? []).map((r) => `| ${(r.content ?? []).map(cell).join(" | ")} |`);
      if (rows.length) rows.splice(1, 0, `|${rows[0].split("|").slice(1, -1).map(() => "---").join("|")}|`);
      t = rows.join("\n");
    } else t = para(n).trim();
    if (t.replace(/[#>\-\s|]/g, "")) out.push(t);
  }
  return out.join("\n\n");
}

const marksOf = (x: Piece) => {
  const style = { ...(x.size && { fontSize: SIZES[x.size] }), ...(x.font && { fontFamily: FONTS[x.font] }), ...(x.color && { color: x.color }), ...(x.bg && { backgroundColor: x.bg }) };
  return [...(x.bold ? [{ type: "bold" }] : []), ...(x.italic ? [{ type: "italic" }] : []), ...(x.underline ? [{ type: "underline" }] : []), ...(x.strike ? [{ type: "strike" }] : []),
    ...(x.href ? [{ type: "link", attrs: { href: x.href } }] : []), ...(Object.keys(style).length ? [{ type: "textStyle", attrs: style }] : [])];
};
const runs = (s: string): J[] => s.split("\n").flatMap((line, i) => [
  ...(i ? [{ type: "hardBreak" }] : []),
  ...inline(line).filter((x) => x.text).map((x): J => ({ type: "text", text: x.text, ...(marksOf(x).length && { marks: marksOf(x) }) })),
]);
const p = (s: string, align?: string): J => ({ type: "paragraph", ...(align && { attrs: { textAlign: align } }), content: runs(s) });

export function textToDoc(body: string): J {
  const content = parseBody(body).map((n: Node): J => {
    switch (n.t) {
      case "h2": case "h3": return { type: "heading", attrs: { level: n.t === "h2" ? 2 : 3, ...(n.align && { textAlign: n.align }) }, content: runs(n.text) };
      case "ul": case "ol": return { type: n.t === "ul" ? "bulletList" : "orderedList", content: n.items.map((x) => ({ type: "listItem", content: [p(x)] })) };
      case "quote": return { type: "blockquote", content: [p(n.text)] };
      case "img": return { type: "image", attrs: { src: n.src, alt: n.alt, title: n.caption || null } };
      case "table": return { type: "table", content: [n.head, ...n.rows].map((r, i) => ({ type: "tableRow", content: r.map((c) => ({ type: i ? "tableCell" : "tableHeader", content: [p(c)] })) })) };
      case "hr": return { type: "horizontalRule" };
      default: return p(n.text, n.align);
    }
  });
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}
