import { GUIDES } from "@/lib/help";
import { getLang } from "@/lib/lang";

export const metadata = { title: "Help for business owners", description: "Short guides to listing your business on YatraKhoj: photos, enquiries, reviews, verification, plans and promotion." };

// DASH-12: short guides in the visitor's language (the header's हिन्दी / English switch). Anchors let the dashboard link straight to one.
export default async function Help() {
  const hi = (await getLang()) === "hi", t = ([en, h]: [string, string]) => (hi ? h : en);
  return (
    <main className="shell max-w-3xl space-y-10 py-10">
      <div className="space-y-2"><p className="eyebrow">{hi ? "मदद" : "Help"}</p>
        <h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.035em] md:text-4xl">{hi ? "व्यवसाय मालिकों के लिए गाइड" : "Guides for business owners"}</h1>
        <p className="text-sm text-gray-600">{hi ? "हर काम कुछ आसान कदमों में। ऊपर “English” दबाकर अंग्रेज़ी में पढ़ें।" : "Each task in a few short steps. Tap “हिन्दी” at the top to read these in Hindi."}</p></div>
      <nav aria-label={hi ? "गाइड" : "Guides"} className="flex flex-wrap gap-2">
        {GUIDES.map((g) => <a key={g.id} href={`#${g.id}`} className="chip">{t(g.title)}</a>)}
      </nav>
      {GUIDES.map((g) => (
        <section key={g.id} id={g.id} className="scroll-mt-24 space-y-3">
          <h2 className="text-xl font-semibold tracking-tight">{t(g.title)}</h2>
          <ol className="list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-gray-700 marker:font-mono marker:text-gray-400">
            {g.steps.map((s, i) => <li key={i}>{t(s)}</li>)}
          </ol>
        </section>
      ))}
    </main>
  );
}
