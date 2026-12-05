import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import Script from "next/script";
import { CaretDown, SignOut, Storefront } from "@phosphor-icons/react/dist/ssr";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/session";
import Logo from "@/components/Logo";
import Track from "@/components/Track";
import { logout } from "./login/actions";
import { setLang } from "./lang";
import { getLang } from "@/lib/lang";
import { nm, tr, type Lang } from "@/lib/i18n";
import "./globals.css";

// SEO-11: GA4 and Search Console switch on only when their IDs are set. The ID format is checked because it goes into an inline script.
const GA_ID = /^G-[A-Z0-9]+$/.test(process.env.NEXT_PUBLIC_GA_ID ?? "") ? process.env.NEXT_PUBLIC_GA_ID : undefined;

async function Header({ lang }: { lang: Lang }) {
  const u = await currentUser(), T = (s: string) => tr(lang, s);
  const link = "rounded-full px-3 py-2 text-gray-600 hover:bg-gray-100 hover:text-ink";
  return (
    <header className="sticky top-0 z-40 border-b border-gray-200/70 bg-paper/80 backdrop-blur-xl print:hidden">
      <div className="shell flex h-16 items-center justify-between gap-4">
        <Logo />
        <nav className="flex items-center gap-1 text-sm">
          <form action={setLang}><input type="hidden" name="lang" value={lang === "hi" ? "en" : "hi"} /><button className={`${link} font-medium`} lang={lang === "hi" ? "en" : "hi"}>{lang === "hi" ? "English" : "हिन्दी"}</button></form>
          {u ? <>
            <Link href="/dashboard" className={`${link} hidden sm:block`}>{T("My businesses")}</Link>
            {(u.isSales || u.isAdmin) && <Link href="/sales" className={`${link} hidden sm:block`}>{T("Sales")}</Link>}
            {u.isAdmin && <Link href="/admin" className={`${link} hidden sm:block`}>{T("Admin")}</Link>}
            <details className="relative [&[open]>summary_svg]:rotate-180">
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full border border-gray-300 bg-white py-1 pr-3 pl-1 hover:border-gray-400 [&::-webkit-details-marker]:hidden">
                <span className="grid size-7 place-items-center rounded-full bg-pine-100 font-mono text-[11px] font-semibold text-pine-800">{u.name ? u.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() : u.mobile.slice(-2)}</span>
                <span className="hidden font-mono text-xs text-gray-600 sm:inline">{u.mobile.slice(0, 5)} {u.mobile.slice(5)}</span>
                <CaretDown size={12} className="text-gray-500 transition-transform" />
              </summary>
              <div className="panel absolute right-0 mt-2 w-56 overflow-hidden p-1.5 text-sm">
                {[["/dashboard", "My businesses"], ...(u.isSales || u.isAdmin ? [["/sales", "Sales"]] : []), ...(u.isAdmin ? [["/admin", "Admin"]] : [])].map(([h, l]) => (
                  <Link key={h} href={h} className="block rounded-xl px-3 py-2 hover:bg-gray-100 sm:hidden">{l}</Link>
                ))}
                <Link href="/enquiries" className="block rounded-xl px-3 py-2 hover:bg-gray-100">{T("My enquiries")}</Link>
                <Link href="/trips" className="block rounded-xl px-3 py-2 hover:bg-gray-100">{T("My trips")}</Link>
                <Link href="/dashboard/notifications" className="block rounded-xl px-3 py-2 hover:bg-gray-100">{T("Notifications")}</Link>
                <Link href="/help" className="block rounded-xl px-3 py-2 hover:bg-gray-100">{T("Help")}</Link>
                <form action={logout}><button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left hover:bg-gray-100"><SignOut size={16} />{T("Log out")}</button></form>
                <form action={logout}><input type="hidden" name="all" value="1" /><button className="w-full rounded-xl px-3 py-2 text-left text-gray-500 hover:bg-gray-100">{T("Log out on every device")}</button></form>
              </div>
            </details>
          </> : <>
            <Link href="/register" className={`${link} hidden items-center gap-1.5 sm:flex`}><Storefront size={16} />{T("List your business")}</Link>
            <Link href="/login" className="btn-primary h-9 px-4">{T("Sign in")}</Link>
          </>}
        </nav>
      </div>
    </header>
  );
}

async function Footer({ lang }: { lang: Lang }) {
  const T = (s: string) => tr(lang, s);
  const dests = await db.destination.findMany({ orderBy: { name: "asc" } });
  return (
    <footer className="mt-24 border-t border-gray-200 print:hidden">
      <div className="shell grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-sm text-sm leading-relaxed text-gray-600">{T("Local stays, taxis, treks and guides on the Garhwal yatra circuit. You talk to the people who run them, on WhatsApp, with no middleman.")}</p>
          <p className="text-sm text-gray-500" lang="hi">हर यात्रा की सही खोज</p>
        </div>
        <div className="space-y-3 text-sm">
          <p className="eyebrow">{T("Destinations")}</p>
          <ul className="space-y-2">{dests.map((d) => <li key={d.id}><Link href={`/${d.slug}`} className="text-gray-700 hover:text-pine-700">{nm(lang, d)}</Link></li>)}</ul>
        </div>
        <div className="space-y-3 text-sm">
          <p className="eyebrow">{T("For businesses")}</p>
          <ul className="space-y-2">
            <li><Link href="/blog" className="text-gray-700 hover:text-pine-700">{T("Travel guides")}</Link></li>
            <li><Link href="/register" className="text-gray-700 hover:text-pine-700">{T("List your business")}</Link></li>
            <li><Link href="/dashboard" className="text-gray-700 hover:text-pine-700">{T("Owner dashboard")}</Link></li>
            <li><Link href="/help" className="text-gray-700 hover:text-pine-700">{T("Help for owners")}</Link></li>
          </ul>
        </div>
      </div>
      <div className="shell flex flex-wrap justify-between gap-2 border-t border-gray-200 py-6 font-mono text-[11px] text-gray-500">
        <span>© {new Date().getFullYear()} YatraKhoj</span><span>Uttarakhand, India</span>
      </div>
    </footer>
  );
}

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
  title: { default: "YatraKhoj - हर यात्रा की सही खोज", template: "%s | YatraKhoj" },
  openGraph: { siteName: "YatraKhoj", locale: "en_IN", type: "website" },
  twitter: { card: "summary_large_image" },
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION || undefined },
  description: "Find trusted local stays, taxis, treks and guides in the Himalayas",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const lang = await getLang();
  return (
    <html lang={lang}>
      <body className={`${geistSans.variable} ${geistMono.variable} flex min-h-[100dvh] flex-col antialiased`}>
        {GA_ID && <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${GA_ID}');`}</Script>
        </>}
        <Header lang={lang} />
        <Track />
        <div className="flex-1">{children}</div>
        <Footer lang={lang} />
      </body>
    </html>
  );
}
