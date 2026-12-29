import { ConsentReset } from "@/components/Consent";
import Link, { LangProvider } from "@/components/L";
import { Bed, Bell, BookOpen, CaretDown, Globe, List, MapPin, Mountains, SignOut, Storefront, Taxi, UserCircle } from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import { indexFor, PAGE_KIND } from "@/lib/blog";
import { db } from "@/lib/db";
import { unreadCount } from "@/lib/inbox";
import { photoUrl } from "@/lib/photos";
import { currentUser } from "@/lib/session";
import Logo from "@/components/Logo";
import SiteContact from "@/components/SiteContact";
import NavLink from "@/components/NavLink";
import { localize } from "@/lib/langurl";
import HeaderSearch from "@/components/HeaderSearch";
import SearchBar from "@/components/SearchBar";
import LangSwitch from "@/components/LangSwitch";
import { logout } from "./login/actions";
import { getLang } from "@/lib/lang";
import { nm, tr, type Lang } from "@/lib/i18n";

// The header and footer live in a template, not the layout: a layout is not re-rendered when you navigate between pages,
// so it would keep the old language's text and links after a move between /hi/... and a signed-in page. A template is.
export default async function Template({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  // SRCH-01: the search row sits under the header and scrolls away, so it never covers in-page anchors. Pages with their own box don't get a second one.
  return <LangProvider lang={lang}><Header lang={lang} /><HeaderSearch><div className="shell pt-3 print:hidden"><div className="mx-auto max-w-2xl"><SearchBar id="q-head" lang={lang} /></div></div></HeaderSearch><div className="flex-1">{children}</div><Footer lang={lang} /></LangProvider>;
}

const NAV: [string, string, Icon][] = [["/#destinations", "Destinations", MapPin], ["/search?q=Homestays", "Stay", Bed], ["/search?q=Taxi", "Taxi & Travel", Taxi], ["/search?q=Trek%20Operators", "Treks & tours", Mountains], ["/blog", "Blog", BookOpen]];

async function Header({ lang }: { lang: Lang }) {
  const u = await currentUser(), T = (s: string) => tr(lang, s), unread = u ? await unreadCount(u.id) : 0;
  const nav = NAV;
  const link = "group flex items-center gap-1.5 rounded-full px-3 py-2 font-medium whitespace-nowrap text-gray-700 hover:bg-orange-50 hover:text-pine-900 active:scale-[0.98] aria-[current=page]:bg-pine-50 aria-[current=page]:font-semibold aria-[current=page]:text-pine-900";
  const tab = "rounded-lg px-3 py-1.5 font-medium whitespace-nowrap text-gray-600 hover:text-pine-900 aria-[current=page]:bg-white aria-[current=page]:font-semibold aria-[current=page]:text-pine-900 aria-[current=page]:shadow-[0_1px_3px_rgba(18,59,93,0.14)]";
  const work: [string, string][] = u ? [["/dashboard", "My businesses"], ...(u.isSales || u.isAdmin ? [["/sales", "Sales"] as [string, string]] : []), ...(u.isAdmin || u.adminRole ? [["/admin", "Admin"] as [string, string]] : [])] : [];
  const initials = u?.name ? u.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() : u?.mobile.slice(-2);
  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/90 backdrop-blur-xl print:hidden">
      {!u && <div className="bg-navy py-2 text-xs text-pine-100 max-sm:hidden">
        <div className="shell flex justify-between gap-4"><span>{T("Local stays, taxis, treks and guides across the Garhwal Himalayas")}</span><span>{T("Made for curious travellers · Built for local businesses")}</span></div>
      </div>}
      <div className="shell flex h-16 items-center gap-4">
        <Logo />
        {/* five links need a wide screen; below it they live in the menu button */}
        <nav className="hidden items-center gap-0.5 border-l border-gray-200 pl-3 text-sm xl:flex" aria-label="Main">
          {nav.map(([h, l, I]) => <NavLink key={h} href={localize(lang, h)} className={link}>{!u && <I size={17} className="text-pine-600 group-hover:text-orange-500" />}{T(l)}</NavLink>)}
        </nav>
        <div className="ml-auto flex items-center gap-1.5 text-sm">
          <span className="flex items-center rounded-full text-gray-500 hover:bg-gray-100 max-sm:[&>svg]:hidden"><Globe size={16} className="ml-2.5 shrink-0" /><LangSwitch lang={lang} className="rounded-full py-2 pr-3 pl-1.5 font-semibold whitespace-nowrap text-gray-700 max-sm:px-2" /></span>
          {u ? <>
            <nav aria-label="Workspace" className="hidden items-center gap-0.5 rounded-xl bg-gray-100 p-1 sm:flex">
              {work.map(([h, l]) => <NavLink key={h} href={h} also={h === "/admin" ? "/verify" : undefined} className={tab}>{T(l)}</NavLink>)}
            </nav>
            <Link href="/notifications" aria-label={`${T("Notifications")}: ${unread} unread`} className="relative grid size-10 place-items-center rounded-xl text-pine-800 hover:bg-gray-100">
              <Bell size={20} />{unread > 0 && <span className="absolute top-0.5 right-0.5 rounded-full bg-orange-500 px-1.5 text-[10px] font-extrabold text-white">{unread > 9 ? "9+" : unread}</span>}
            </Link>
            <details data-clarity-mask="true" className="relative [&[open]>summary_svg]:rotate-180">
              <summary aria-label={T("My account")} className="flex cursor-pointer list-none items-center gap-2 rounded-xl py-1 pr-2 pl-1 hover:bg-gray-100 [&::-webkit-details-marker]:hidden">
                <span className="grid size-8 place-items-center overflow-hidden rounded-full bg-pine-800 text-[11px] font-semibold text-white">{u.photo ? <img src={photoUrl(u.photo, true)} alt="" className="size-full object-cover" /> : initials}</span>
                {u.name && <span className="hidden max-w-24 truncate font-semibold text-pine-900 md:inline">{u.name.split(/\s+/)[0]}</span>}
                <CaretDown size={12} className="text-gray-500 transition-transform" />
              </summary>
              <div className="panel absolute right-0 mt-2 w-56 overflow-hidden p-1.5 text-sm">
                <p className="mb-1 border-b border-gray-200 px-3 pt-1 pb-2"><span className="block truncate font-semibold text-pine-900">{u.name}</span><span className="font-mono text-xs text-gray-500">{u.mobile}</span></p>
                {work.map(([h, l]) => (
                  <Link key={h} href={h} className="block rounded-lg px-3 py-2 hover:bg-gray-100 sm:hidden">{l}</Link>
                ))}
                <Link href="/account" className="block rounded-lg px-3 py-2 hover:bg-gray-100">{T("My account")}</Link>
                <Link href="/enquiries" className="block rounded-lg px-3 py-2 hover:bg-gray-100">{T("My enquiries")}</Link>
                <Link href="/trips" className="block rounded-lg px-3 py-2 hover:bg-gray-100">{T("My trips")}</Link>
                <Link href="/dashboard/notifications" className="block rounded-lg px-3 py-2 hover:bg-gray-100">{T("Notifications")}</Link>
                <Link href="/help" className="block rounded-lg px-3 py-2 hover:bg-gray-100">{T("Help")}</Link>
                <form action={logout} data-quiet><button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-gray-100"><SignOut size={16} />{T("Log out")}</button></form>
                <form action={logout} data-quiet><input type="hidden" name="all" value="1" /><button className="w-full rounded-lg px-3 py-2 text-left text-gray-500 hover:bg-gray-100">{T("Log out on every device")}</button></form>
              </div>
            </details>
          </> : <>
            <div className="flex items-center rounded-full border border-gray-200 bg-white p-1 text-sm font-bold whitespace-nowrap text-pine-800 max-sm:hidden">
              <Link href="/login" className="flex h-8 items-center gap-1.5 rounded-full px-3 hover:bg-gray-100"><UserCircle size={17} />{T("Log in")}</Link>
              <Link href="/login?mode=signup" className="flex h-8 items-center rounded-full bg-pine-800 px-3.5 text-white hover:bg-pine-700 hover:text-white max-md:hidden">{T("Sign up")}</Link>
            </div>
            <Link href="/register" className="btn-primary ml-1 h-10 rounded-full px-4 max-sm:px-3 max-sm:text-xs"><Storefront size={17} className="max-sm:hidden" />{T("List your business")}</Link>
          </>}
          <details className="xl:hidden">
            <summary className="grid size-10 cursor-pointer list-none place-items-center rounded-xl border border-gray-300 [&::-webkit-details-marker]:hidden" aria-label="Menu"><List size={20} /></summary>
            <nav className="absolute inset-x-0 top-full grid border-b border-gray-200 bg-white px-5 pb-3 shadow-lg" aria-label="Mobile">
              {nav.map(([h, l, I]) => <Link key={h} href={h} className="flex items-center gap-3 border-b border-gray-200 py-3 text-sm font-bold text-pine-800 last:border-0"><I size={18} className="text-orange-500" />{T(l)}</Link>)}
              {!u && <><Link href="/login" className="py-3 text-sm font-bold text-pine-800 sm:hidden">{T("Log in")}</Link><Link href="/login?mode=signup" className="py-3 text-sm font-bold text-pine-800 md:hidden">{T("Sign up")}</Link></>}
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}

async function Footer({ lang }: { lang: Lang }) {
  const T = (s: string) => tr(lang, s);
  const [dests, cats, pages] = await Promise.all([db.destination.findMany({ where: { published: true }, orderBy: { name: "asc" } }), db.category.findMany({ where: { active: true }, orderBy: { name: "asc" } }), indexFor(lang, new Date(), PAGE_KIND)]);
  const h = "mb-4 text-sm font-bold text-white", a = "block py-1.5 text-sm text-pine-200 hover:text-orange-300";
  return (
    <footer className="mt-24 bg-navy text-pine-100 print:hidden">
      <div className="shell grid gap-10 py-14 sm:grid-cols-2 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div className="space-y-3 max-sm:col-span-2">
          <Logo className="w-fit rounded-xl bg-white px-2 py-1" />
          <p className="max-w-xs text-sm leading-relaxed text-pine-200">{T("Local stays, taxis, treks and guides on the Garhwal yatra circuit. You talk to the people who run them, on WhatsApp, with no middleman.")}</p>
          <p className="text-sm text-pine-300" lang="hi">हर यात्रा की सही खोज</p>
          <SiteContact className="pt-2 text-pine-200" />
        </div>
        <div>
          <p className={h}>{T("Destinations")}</p>
          {dests.map((d) => <Link key={d.id} href={`/${d.slug}`} className={a}>{nm(lang, d)}</Link>)}
        </div>
        <div>
          <p className={h}>{T("Explore")}</p>
          {cats.map((c) => <Link key={c.id} href={`/search?q=${encodeURIComponent(c.name)}`} className={a}>{nm(lang, c)}</Link>)}
        </div>
        <div>
          <p className={h}>{T("For businesses")}</p>
          <Link href="/blog" className={a}>{T("Blog")}</Link>
          <Link href="/register" className={a}>{T("List your business")}</Link>
          <Link href="/for-business#pricing" className={a}>{T("Plans & pricing")}</Link>
          <Link href="/dashboard" className={a}>{T("Owner dashboard")}</Link>
          <Link href="/help" className={a}>{T("Help for owners")}</Link>
        </div>
      </div>
      <div className="shell flex flex-wrap justify-between gap-2 border-t border-white/10 py-5 text-xs text-pine-300">
        <span className="flex flex-wrap gap-4"><span>© {new Date().getFullYear()} YatraKhoj</span><Link href="/about" className="hover:text-orange-300">{T("About")}</Link><Link href="/contact" className="hover:text-orange-300">{T("Contact")}</Link><Link href="/review-guidelines" className="hover:text-orange-300">{T("Review guidelines")}</Link><Link href="/privacy" className="hover:text-orange-300">{T("Privacy policy")}</Link><Link href="/terms" className="hover:text-orange-300">{T("Terms of use")}</Link><Link href="/refund-policy" className="hover:text-orange-300">{T("Refund policy")}</Link><Link href="/sponsored-content-policy" className="hover:text-orange-300">{T("Sponsored content policy")}</Link>{pages.map((p) => <Link key={p.id} href={`/blog/${p.slug}`} className="hover:text-orange-300">{p.title}</Link>)}</span><span className="flex gap-4"><ConsentReset label={T("Analytics choice")} /><span>Uttarakhand, India</span></span>
      </div>
    </footer>
  );
}
