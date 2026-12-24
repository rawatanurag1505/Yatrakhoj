import type { Metadata } from "next";
import { Noto_Sans_Devanagari, Plus_Jakarta_Sans } from "next/font/google";
import Script from "next/script";
import { ConsentBanner } from "@/components/Consent";
import Track from "@/components/Track";
import Drafts from "@/components/Drafts";
import SaveStatus from "@/components/SaveStatus";
import { currentUser } from "@/lib/session";
import { analyticsOn, consentAsked } from "@/lib/consent";
import { tr } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE, siteSettings } from "@/lib/settings";
import "./globals.css";

// SEO-11: GA4 and Search Console switch on only when their IDs are set (/admin/settings, or the environment). GA4 also needs
// the visitor to have accepted analytics (lib/consent.ts). The ID format is checked because it goes into an inline script.
const gaId = (v: string | undefined) => (/^G-[A-Z0-9]+$/.test(v ?? "") ? v : undefined);

const latin = Plus_Jakarta_Sans({ variable: "--font-latin", subsets: ["latin"] });
const deva = Noto_Sans_Devanagari({ variable: "--font-deva", subsets: ["devanagari"], preload: false }); // Hindi pages only

// The defaults and the verification code can be changed at /admin/settings.
export async function generateMetadata(): Promise<Metadata> {
  const s = await siteSettings();
  return {
    metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
    title: { default: s.title || DEFAULT_TITLE, template: "%s | YatraKhoj" },
    openGraph: { siteName: "YatraKhoj", locale: "en_IN", type: "website" },
    twitter: { card: "summary_large_image" },
    verification: { google: s.google || process.env.GOOGLE_SITE_VERIFICATION || undefined },
    description: s.description || DEFAULT_DESCRIPTION,
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const lang = await getLang(), on = await analyticsOn(), asked = await consentAsked();
  const GA_ID = gaId((await siteSettings()).ga || process.env.NEXT_PUBLIC_GA_ID);
  return (
    <html lang={lang} className={`${latin.variable} ${deva.variable}`}>
      <body className="flex min-h-[100dvh] flex-col antialiased">
        {GA_ID && on && <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${GA_ID}');`}</Script>
        </>}
        <Track />
        {children}
        <SaveStatus />
        <Drafts user={(await currentUser())?.id ?? 0} />
        {!asked && <ConsentBanner text={tr(lang, "We use cookies to count visits and searches so we can improve YatraKhoj and show businesses how travellers find them. Nothing about you is recorded unless you accept.")} accept={tr(lang, "Accept")} decline={tr(lang, "Decline")} />}
      </body>
    </html>
  );
}
