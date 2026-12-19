import Link from "@/components/L";
import { inline, type Node } from "@/lib/blog";

// Article text from lib/blog.ts parseBody(), as React elements only (no HTML from the editor ever reaches the page)
const a = "font-semibold text-pine-700 underline decoration-orange-400 decoration-2 underline-offset-2 hover:text-orange-600";

export function Inline({ text }: { text: string }) {
  return <>{inline(text).map((x, i) => x.href
    ? x.href.startsWith("/") ? <Link key={i} href={x.href} className={a}>{x.text}</Link> : <a key={i} href={x.href} rel="noopener noreferrer" target={/^https?:/i.test(x.href) ? "_blank" : undefined} className={a}>{x.text}</a>
    : x.bold ? <strong key={i} className="font-bold text-ink">{x.text}</strong> : x.text)}</>;
}

function Block({ n }: { n: Node }) {
  switch (n.t) {
    case "h2": return <h2 className="scroll-mt-24 pt-6 text-2xl font-extrabold tracking-[-0.03em] text-pine-800 md:text-3xl"><Inline text={n.text} /></h2>;
    case "h3": return <h3 className="pt-2 text-lg font-bold text-pine-800"><Inline text={n.text} /></h3>;
    case "ul": return <ul className="list-disc space-y-2 pl-6 marker:text-orange-500">{n.items.map((x, i) => <li key={i}><Inline text={x} /></li>)}</ul>;
    case "ol": return <ol className="list-decimal space-y-2 pl-6 marker:font-bold marker:text-orange-500">{n.items.map((x, i) => <li key={i}><Inline text={x} /></li>)}</ol>;
    case "quote": return <p className="whitespace-pre-line rounded-2xl border-l-4 border-orange-400 bg-orange-50 px-5 py-4 text-base text-gray-800"><Inline text={n.text} /></p>;
    case "table": return (
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="bg-pine-50 text-pine-800"><tr>{n.head.map((h, i) => <th key={i} scope="col" className="px-4 py-3 font-bold"><Inline text={h} /></th>)}</tr></thead>
          <tbody>{n.rows.map((r, i) => <tr key={i} className="border-t border-gray-200 even:bg-snow/60">{r.map((c, j) => <td key={j} className="px-4 py-3 align-top"><Inline text={c} /></td>)}</tr>)}</tbody>
        </table>
      </div>);
    default: return <p className="whitespace-pre-line"><Inline text={n.text} /></p>;
  }
}

// a "###" question and everything under it until the next heading is one collapsible FAQ item; consecutive ones form one group
export default function Prose({ nodes, faqTitle = "Common questions" }: { nodes: Node[]; faqTitle?: string }) {
  const out: React.ReactNode[] = [];
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].t !== "h3") { out.push(<Block key={i} n={nodes[i]} />); continue; }
    const items: { q: Node; body: Node[] }[] = [];
    while (i < nodes.length && nodes[i].t === "h3") {
      const q = nodes[i++], body: Node[] = [];
      while (i < nodes.length && nodes[i].t !== "h3" && nodes[i].t !== "h2") body.push(nodes[i++]);
      items.push({ q, body });
    }
    i--;
    out.push(
      <section key={i} className="space-y-3 pt-4">
        <p className="eyebrow">{faqTitle}</p>
        <div className="divide-y divide-gray-200 rounded-2xl border border-gray-200 bg-white">
          {items.map((it, k) => (
            <details key={k} className="group px-5 py-4" open={k === 0}>
              <summary className="flex cursor-pointer list-none items-start justify-between gap-4 font-bold text-pine-800 [&::-webkit-details-marker]:hidden"><span><Inline text={(it.q as { text: string }).text} /></span><span aria-hidden className="text-xl leading-none text-orange-500 transition group-open:rotate-45">+</span></summary>
              <div className="space-y-3 pt-3 text-base">{it.body.map((b, j) => <Block key={j} n={b} />)}</div>
            </details>
          ))}
        </div>
      </section>,
    );
  }
  return <>{out}</>;
}
