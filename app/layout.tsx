import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import Track from "@/components/Track";
import { getLang } from "@/lib/lang";
import "./globals.css";

// SEO-11: GA4 and Search Console switch on only when their IDs are set. The ID format is checked because it goes into an inline script.
const GA_ID = /^G-[A-Z0-9]+$/.test(process.env.NEXT_PUBLIC_GA_ID ?? "") ? process.env.NEXT_PUBLIC_GA_ID : undefined;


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
        <Track />
        {children}
      </body>
    </html>
  );
}
