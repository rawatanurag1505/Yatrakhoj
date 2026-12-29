"use client";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useState } from "react";
import { stripHi } from "@/lib/langurl";

// Signed-in screens, and pages whose address carries a secret. Google and Clarity are never started on these.
export const PRIVATE = /^\/(admin|dashboard|sales|account|notifications|enquiries|trips|login|register|claim|invoice|verify|social)(\/|$)|^\/business\/[^/]+\/claim(\/|$)/;

// Once started on a public page they stay running as the visitor clicks on, so private screens are marked for Clarity to mask.
// Keyed, because Clarity only honours the mark if it is there when the content arrives.
export function Masked({ children }: { children: React.ReactNode }) {
  const hide = PRIVATE.test(stripHi(usePathname()));
  return <div key={hide ? "private" : "public"} className="contents" data-clarity-mask={hide ? "true" : undefined}>{children}</div>;
}

// The ids are checked in the layout: they go into inline scripts. A GTM- container brings its own Analytics and page views.
export default function Tags({ google, clarity }: { google?: string; clarity?: string }) {
  const path = usePathname(), [on, setOn] = useState(false);
  useEffect(() => { if (!PRIVATE.test(stripHi(path))) setOn(true); }, [path]);
  if (!on) return null;
  const gtm = google?.startsWith("GTM-");
  return (<>
    {google && <>
      <Script src={`https://www.googletagmanager.com/${gtm ? "gtm.js" : "gtag/js"}?id=${google}`} strategy="afterInteractive" />
      <Script id="google-tag" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());${gtm ? "" : `gtag('config','${google}');`}`}</Script>
    </>}
    {/* not id="clarity": an element id becomes window.clarity, which the snippet would mistake for its own function */}
    {clarity && <Script id="ms-clarity" strategy="afterInteractive">{`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y)})(window,document,"clarity","script","${clarity}");`}</Script>}
  </>);
}
