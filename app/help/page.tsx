import { GUIDES } from "@/lib/help";
import { getLang } from "@/lib/lang";

export const metadata = { title: "Help for business owners", description: "Short guides to listing your business on YatraKhoj: photos, enquiries, reviews, verification, plans and promotion." };

// DASH-12: short guides in the visitor's language (the header's हिन्दी / English switch). Anchors let the dashboard link straight to one.
export default async function Help() {
  const hi = (await getLang()) === "hi", t = ([en, h]: [string, string]) => (hi ? h : en);
  return (
    <main data-workspace className="shell grid grid-cols-1 gap-6 py-6 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-8 lg:py-8">
      <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
        <nav aria-label={hi ? "गाइड" : "Guides"} className="flex gap-1 overflow-x-auto border-b border-gray-200 pb-2 text-sm lg:block lg:space-y-1 lg:border-r lg:border-b-0 lg:pr-4 lg:pb-0">
          {GUIDES.map((g) => <a key={g.id} href={`#${g.id}`} className="block rounded-lg px-3 py-2 whitespace-nowrap text-gray-700 hover:bg-gray-100 hover:text-pine-900 active:scale-[0.98] lg:whitespace-normal">{t(g.title)}</a>)}
        </nav>
      </aside>
      <div className="min-w-0 space-y-6">
        <header className="rise border-b border-gray-200 pb-5">
          <h1 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800">{hi ? "व्यवसाय मालिकों के लिए गाइड" : "Guides for business owners"}</h1>
          <p className="mt-1.5 text-sm text-gray-600">{hi ? "हर काम कुछ आसान कदमों में। ऊपर “English” दबाकर अंग्रेज़ी में पढ़ें।" : "Each task in a few short steps. Tap “हिन्दी” at the top to read these in Hindi."}</p>
        </header>
        {/* columns, not a grid: guides differ in length and a grid would leave holes under the short ones */}
        <div className="gap-5 xl:columns-2">
          {GUIDES.map((g) => (
            <section key={g.id} id={g.id} className="mb-5 scroll-mt-24 break-inside-avoid rounded-2xl border border-gray-200 bg-white p-5 target:border-pine-600 target:bg-pine-50/40 md:p-6">
              <h2 className="mb-4 text-lg font-bold tracking-tight text-pine-800">{t(g.title)}</h2>
              <ol className="space-y-3 text-sm leading-relaxed text-gray-700">
                {g.steps.map((s, i) => (
                  <li key={i} className="flex gap-3"><span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-pine-50 font-mono text-xs font-semibold text-pine-800">{i + 1}</span><span className="min-w-0">{t(s)}</span></li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
