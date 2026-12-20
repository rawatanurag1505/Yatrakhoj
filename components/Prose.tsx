import Link from "@/components/L";
import React from "react";
import { FONTS, inline, SIZES, type Node } from "@/lib/blog";

// Article text from lib/blog.ts parseBody(), as React elements only (no HTML from the editor ever reaches the page)
const a = "font-semibold text-pine-700 underline decoration-orange-400 decoration-2 underline-offset-2 hover:text-orange-600";

export function Inline({ text }: { text: string }) {
  return <>{inline(text).map((x, i) => {
    let el: React.ReactNode = x.text;
    if (x.href) el = x.href.startsWith("/") ? <Link href={x.href} className={a}>{x.text}</Link> : <a href={x.href} rel="noopener noreferrer" target={/^https?:/i.test(x.href) ? "_blank" : undefined} className={a}>{x.text}</a>;
    if (x.strike) el = <s>{el}</s>;
    if (x.underline && !x.href) el = <u className="underline-offset-2">{el}</u>;
    if (x.italic) el = <em>{el}</em>;
    if (x.bold) el = <strong className="font-bold text-ink">{el}</strong>;
    // sizes, fonts and colours come only from the fixed tables in lib/blog.ts, never from the pasted text
    const style = { ...(x.size && { fontSize: SIZES[x.size] }), ...(x.font && { fontFamily: FONTS[x.font] }), ...(x.color && { color: x.color }), ...(x.bg && { backgroundColor: x.bg, borderRadius: "0.2em", padding: "0 0.15em" }) };
    return Object.keys(style).length ? <span key={i} style={style}>{el}</span> : <React.Fragment key={i}>{el}</React.Fragment>;
  })}</>;
}

const HEAD = { 1: "pt-8 text-3xl font-extrabold tracking-[-0.04em] md:text-4xl", 2: "pt-6 text-2xl font-extrabold tracking-[-0.03em] md:text-3xl", 3: "pt-2 text-xl font-bold", 4: "pt-2 text-lg font-bold", 5: "pt-1 text-base font-bold", 6: "pt-1 text-sm font-bold tracking-wide uppercase" };
const ALIGN = { center: "text-center", right: "text-right", justify: "text-justify" };

function Block({ n }: { n: Node }) {
  switch (n.t) {
    case "hr": return <hr className="my-6 border-gray-200" />;
    case "h": {
      const H = `h${n.level}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
      return <H className={`${n.align ? ALIGN[n.align] : ""} ${HEAD[n.level]} scroll-mt-24 text-pine-800`}><Inline text={n.text} /></H>;
    }
    case "ul": return <ul className="list-disc space-y-2 pl-6 marker:text-orange-500">{n.items.map((x, i) => <li key={i}><Inline text={x} /></li>)}</ul>;
    case "ol": return <ol className="list-decimal space-y-2 pl-6 marker:font-bold marker:text-orange-500">{n.items.map((x, i) => <li key={i}><Inline text={x} /></li>)}</ol>;
    case "quote": return <p className="whitespace-pre-line rounded-2xl border-l-4 border-orange-400 bg-orange-50 px-5 py-4 text-base text-gray-800"><Inline text={n.text} /></p>;
    case "img": return (
      <figure className="space-y-2">
        <img src={n.src} alt={n.alt} loading="lazy" className="w-full rounded-2xl object-cover" />
        {n.caption && <figcaption className="text-center text-sm text-gray-500">{n.caption}</figcaption>}
      </figure>);
    case "table": return (
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="bg-pine-50 text-pine-800"><tr>{n.head.map((h, i) => <th key={i} scope="col" className="px-4 py-3 font-bold"><Inline text={h} /></th>)}</tr></thead>
          <tbody>{n.rows.map((r, i) => <tr key={i} className="border-t border-gray-200 even:bg-snow/60">{r.map((c, j) => <td key={j} className="px-4 py-3 align-top"><Inline text={c} /></td>)}</tr>)}</tbody>
        </table>
      </div>);
    default: return <p className={`whitespace-pre-line ${n.align ? ALIGN[n.align] : ""}`}><Inline text={n.text} /></p>;
  }
}

export default function Prose({ nodes }: { nodes: Node[] }) {
  return <>{nodes.map((n, i) => <Block key={i} n={n} />)}</>;
}
