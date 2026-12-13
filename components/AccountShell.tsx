import Link from "next/link";
import { ArrowRight, Bell, ChatCircleText, Suitcase, UserCircle } from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import NavLink from "./NavLink";

const NAV: [string, string, Icon][] = [["My account", "/account", UserCircle], ["My trips", "/trips", Suitcase], ["My enquiries", "/enquiries", ChatCircleText], ["Notifications", "/dashboard/notifications", Bell]];

// The signed-in traveller's pages: the same full-width frame and side rail as Sales, one scrolling row on a phone
export default function AccountShell({ title, intro, children }: { title: string; intro: React.ReactNode; children: React.ReactNode }) {
  return (
    <main data-workspace className="shell grid grid-cols-1 gap-6 py-6 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-8 lg:py-8">
      <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
        <nav aria-label="Your account" className="flex gap-1 overflow-x-auto border-b border-gray-200 pb-2 text-sm lg:block lg:min-h-80 lg:space-y-1 lg:border-r lg:border-b-0 lg:pr-4 lg:pb-0">
          {NAV.map(([label, href, I]) => (
            <NavLink key={href} href={href} className="flex items-center gap-2.5 rounded-lg px-3 py-2 whitespace-nowrap text-gray-700 hover:bg-gray-100 hover:text-pine-900 active:scale-[0.98] aria-[current=page]:bg-pine-800 aria-[current=page]:font-semibold aria-[current=page]:text-white">
              <I size={17} />{label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 space-y-6">
        <header className="rise border-b border-gray-200 pb-5">
          <h1 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800">{title}</h1>
          <p className="mt-1.5 max-w-[70ch] text-sm leading-relaxed text-gray-600">{intro}</p>
        </header>
        {children}
      </div>
    </main>
  );
}

export function Empty({ icon: I, title, text, cta }: { icon: Icon; title: string; text: string; cta: string }) {
  return (
    <div className="rise flex flex-wrap items-center gap-5 rounded-2xl border border-dashed border-gray-300 bg-pine-50/40 px-6 py-10 md:px-10" style={{ "--i": 1 } as React.CSSProperties}>
      <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white text-pine-700 shadow-[0_8px_20px_rgba(18,59,93,0.10)]"><I size={26} /></span>
      <div className="min-w-0 flex-1 basis-64"><h2 className="text-lg font-bold text-pine-800">{title}</h2><p className="mt-1 max-w-[60ch] text-sm leading-relaxed text-gray-600">{text}</p></div>
      <Link href="/search" className="btn-primary h-11 px-5">{cta} <ArrowRight size={16} /></Link>
    </div>
  );
}
