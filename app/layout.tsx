import type { Metadata } from "next";
import { Noto_Sans_Devanagari, Plus_Jakarta_Sans } from "next/font/google";
import { ConsentBanner } from "@/components/Consent";
import Track from "@/components/Track";
import Drafts from "@/components/Drafts";
import Tags, { Masked } from "@/components/Tags";
import SaveStatus from "@/components/SaveStatus";
import { currentUser } from "@/lib/session";
import { analyticsOn, consentAsked } from "@/lib/consent";
import { tr } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE, siteSettings } from "@/lib/settings";
import "./globals.css";

// SEO-11: Analytics (or Tag Manager), Clarity and Search Console switch on only when their IDs are set (/admin/settings, or the
// environment). The first two also need the visitor to have accepted analytics (lib/consent.ts).
// The ID formats are checked because they go into inline scripts.
const id = (re: RegExp, v: string | undefined) => (re.test(v ?? "") ? v : undefined);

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
  const s = await siteSettings();
  const google = id(/^(G|GTM)-[A-Z0-9]+$/, s.ga || process.env.NEXT_PUBLIC_GA_ID), clarity = id(/^[a-z0-9]{6,20}$/, s.clarity);
  return (
    <html lang={lang} className={`${latin.variable} ${deva.variable}`}>
      <body className="flex min-h-[100dvh] flex-col antialiased">
        {on && (google || clarity) && <Tags google={google} clarity={clarity} />}
        <Track />
        <Masked>{children}</Masked>
        <SaveStatus />
        <Drafts user={(await currentUser())?.id ?? 0} />
        {!asked && <ConsentBanner text={tr(lang, "We use cookies to count visits and searches, and Google Analytics and Microsoft Clarity to see how pages are used, including clicks and scrolling, so we can improve YatraKhoj and show businesses how travellers find them. Nothing about you is recorded unless you accept.")} accept={tr(lang, "Accept")} decline={tr(lang, "Decline")} />}
      </body>
    </html>
  );
}
