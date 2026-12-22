import { alternates } from "@/lib/langurl";
import { getLang } from "@/lib/lang";
import { helpGuides, publicPage, txt } from "@/lib/pages";

export async function generateMetadata() {
  const lang = await getLang(), page = await publicPage("help", lang);
  return { title: page.seoTitle, description: page.metaDescription, alternates: alternates(lang, "/help") };
}
export const dynamic = "force-dynamic";

// DASH-12: short guides in the visitor's language (the header's हिन्दी / English switch). Anchors let the dashboard link straight to one.
// Admins edit them at /admin/pages/help.
export default async function Help() {
  const lang = await getLang(), { content } = await publicPage("help", lang), guides = helpGuides(content), intro = txt(content, "intro");
  return (
    <main data-workspace className="shell grid grid-cols-1 gap-6 py-6 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-8 lg:py-8">
      <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
        <nav aria-label={lang === "hi" ? "गाइड" : "Guides"} className="flex gap-1 overflow-x-auto border-b border-gray-200 pb-2 text-sm lg:block lg:space-y-1 lg:border-r lg:border-b-0 lg:pr-4 lg:pb-0">
          {guides.map((g) => <a key={g.id} href={`#${g.id}`} className="block rounded-lg px-3 py-2 whitespace-nowrap text-gray-700 hover:bg-gray-100 hover:text-pine-900 active:scale-[0.98] lg:whitespace-normal">{g.title}</a>)}
        </nav>
      </aside>
      <div className="min-w-0 space-y-6">
        <header className="rise border-b border-gray-200 pb-5">
          <h1 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800">{txt(content, "heading")}</h1>
          {intro && <p className="mt-1.5 text-sm whitespace-pre-line text-gray-600">{intro}</p>}
        </header>
        {/* columns, not a grid: guides differ in length and a grid would leave holes under the short ones */}
        <div className="gap-5 xl:columns-2">
          {guides.map((g) => (
            <section key={g.id} id={g.id} className="mb-5 scroll-mt-24 break-inside-avoid rounded-2xl border border-gray-200 bg-white p-5 target:border-pine-600 target:bg-pine-50/40 md:p-6">
              <h2 className="mb-4 text-lg font-bold tracking-tight break-words text-pine-800">{g.title}</h2>
              <ol className="space-y-3 text-sm leading-relaxed text-gray-700">
                {g.steps.map((s, i) => (
                  <li key={i} className="flex gap-3"><span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-pine-50 font-mono text-xs font-semibold text-pine-800">{i + 1}</span><span className="min-w-0 break-words">{s}</span></li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
