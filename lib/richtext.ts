// The visual editor (components/RichEditor.tsx) edits a TipTap document; what is stored is still the plain text format of lib/blog.ts,
// so the article page, the Hindi versions and the history all keep working. These two functions convert between the two.
// ponytail: the text format has no escapes, so typing a literal "**x**" or a line starting "- " in the visual editor comes back as formatting.
import { IMG, inline, parseBody, safeHref, type Node } from "./blog";

export type J = { type: string; text?: string; attrs?: Record<string, unknown>; marks?: { type: string; attrs?: Record<string, unknown> }[]; content?: J[] };

const one = (s: string) => s.replace(/\s*\n\s*/g, " ").trim();

function text(n: J): string {
  if (n.type === "hardBreak") return "\n";
  if (n.type !== "text") return (n.content ?? []).map(text).join("");
  let t = n.text ?? "";
  const link = n.marks?.find((m) => m.type === "link"), href = link ? safeHref(String(link.attrs?.href ?? "")) : null;
  if (href && t.trim()) t = t.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_, a, b, c) => `${a}[${b}](${href})${c}`);
  if (n.marks?.some((m) => m.type === "bold") && t.trim()) t = t.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_, a, b, c) => `${a}**${b}**${c}`);
  return t;
}
const para = (n: J) => (n.content ?? []).map(text).join("");
const items = (n: J) => (n.content ?? []).map((li) => one((li.content ?? []).map(para).join(" "))).filter(Boolean);
const cell = (c: J) => one((c.content ?? []).map(para).join(" ")).replace(/\|/g, "/");

export function docToText(doc: J): string {
  const out: string[] = [];
  for (const n of doc.content ?? []) {
    let t = "";
    if (n.type === "paragraph") t = para(n).trim();
    else if (n.type === "heading") t = `${Number(n.attrs?.level) === 3 ? "###" : "##"} ${one(para(n))}`;
    else if (n.type === "bulletList") t = items(n).map((x) => `- ${x}`).join("\n");
    else if (n.type === "orderedList") t = items(n).map((x, i) => `${i + 1}. ${x}`).join("\n");
    else if (n.type === "image") { const m = `![${String(n.attrs?.alt ?? "").replace(/[\[\]\n]/g, " ").trim()}](${n.attrs?.src})`; t = IMG.test(m) ? m : ""; } // another site's picture is dropped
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

const runs = (s: string): J[] => s.split("\n").flatMap((line, i) => [
  ...(i ? [{ type: "hardBreak" }] : []),
  ...inline(line).filter((x) => x.text).map((x): J => ({ type: "text", text: x.text, ...((x.bold || x.href) && { marks: [...(x.bold ? [{ type: "bold" }] : []), ...(x.href ? [{ type: "link", attrs: { href: x.href } }] : [])] }) })),
]);
const p = (s: string): J => ({ type: "paragraph", content: runs(s) });

export function textToDoc(body: string): J {
  const content = parseBody(body).map((n: Node): J => {
    switch (n.t) {
      case "h2": case "h3": return { type: "heading", attrs: { level: n.t === "h2" ? 2 : 3 }, content: runs(n.text) };
      case "ul": case "ol": return { type: n.t === "ul" ? "bulletList" : "orderedList", content: n.items.map((x) => ({ type: "listItem", content: [p(x)] })) };
      case "quote": return { type: "blockquote", content: [p(n.text)] };
      case "img": return { type: "image", attrs: { src: n.src, alt: n.alt } };
      case "table": return { type: "table", content: [n.head, ...n.rows].map((r, i) => ({ type: "tableRow", content: r.map((c) => ({ type: i ? "tableCell" : "tableHeader", content: [p(c)] })) })) };
      default: return p(n.text);
    }
  });
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}
