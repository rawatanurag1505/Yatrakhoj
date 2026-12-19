import { Inline } from "@/components/Prose";
import type { Faq } from "@/lib/blog";

// "Frequently asked questions" at the end of an article: one collapsible item per question, the first open
export default function Faqs({ items, eyebrow, title }: { items: Faq[]; eyebrow: string; title: string }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="faq" className="space-y-3 pt-6">
      <p className="eyebrow">{eyebrow}</p>
      <h2 id="faq" className="text-2xl font-extrabold tracking-[-0.03em] text-pine-800 md:text-3xl">{title}</h2>
      <div className="divide-y divide-gray-200 rounded-2xl border border-gray-200 bg-white">
        {items.map((f, i) => (
          <details key={i} className="group px-5 py-4" open={i === 0}>
            <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-base font-bold text-pine-800 md:text-lg [&::-webkit-details-marker]:hidden">
              <span>{f.q}</span><span aria-hidden className="text-xl leading-none text-orange-500 transition group-open:rotate-45">+</span>
            </summary>
            <p className="pt-3 text-base whitespace-pre-line text-gray-700"><Inline text={f.a} /></p>
          </details>
        ))}
      </div>
    </section>
  );
}
