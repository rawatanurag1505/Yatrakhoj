import type { Lang } from "./i18n";

// Language in the URL (SEO-13): public pages exist twice, /chopta in English and /hi/chopta in Hindi. A middleware rewrites /hi/x to /x
// and tells the page which language to render, so every page is written once. Pages like the dashboard are signed-in screens with no
// Hindi twin; they follow the language cookie. The blog has its own Hindi posts with their own URLs.
// ponytail: no destination or category may use the slug "hi" (it would be shadowed by /hi).
const OWN_LANGUAGE = /^\/(admin|dashboard|sales|login|register|enquiries|trips|api|media|go|claim|verify|social|invoice|blog|developers|uploads)(\/|$)|^\/business\/[^/]+\/claim(\/|$)/;

const pathOf = (href: string) => href.split(/[?#]/)[0] || "/";
export const isLocalized = (href: string) => !OWN_LANGUAGE.test(pathOf(href));
export const isHiPath = (path: string) => path === "/hi" || path.startsWith("/hi/");
// "/hi/chopta?x=1" -> "/chopta?x=1"
export const stripHi = (href: string) => (isHiPath(pathOf(href)) ? href.replace(/^\/hi/, "") || "/" : href).replace(/^(?=[?#])/, "/");

// Where a link should point in this language; anything outside the site's own public pages is left alone
export const localize = (lang: Lang, href: string) =>
  lang === "hi" && href.startsWith("/") && !href.startsWith("//") && isLocalized(href) && !isHiPath(pathOf(href)) ? `/hi${href === "/" ? "" : href}` : href;

// <link rel="canonical"> and hreflang for a public page, given its English path
export const alternates = (lang: Lang, path: string) => ({ canonical: localize(lang, path), languages: { en: path, hi: localize("hi", path), "x-default": path } });
