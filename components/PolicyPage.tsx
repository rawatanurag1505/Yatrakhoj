import Prose from "@/components/Prose";
import { parseBody } from "@/lib/blog";

// NFR-COMP-02: legal and policy pages, rendered from lib/pages.ts (published admin override or built-in copy).
// Text uses the blog format and is rendered as React elements only, never as HTML.
export default function PolicyPage({ title, intro, body }: { title: string; intro: string; body: string }) {
  return (
    <main className="shell max-w-3xl space-y-6 py-10">
      <h1 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl">{title}</h1>
      {intro && <p className="text-lg leading-relaxed text-gray-600">{intro}</p>}
      <div className="space-y-4 text-gray-700"><Prose nodes={parseBody(body)} /></div>
    </main>
  );
}
