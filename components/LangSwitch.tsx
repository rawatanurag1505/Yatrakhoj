"use client";
import { isLocalized, localize, stripHi } from "@/lib/langurl";

// The language button. A plain link, so it loads a fresh page (the shared layout can't go stale), and it sets the cookie that
// signed-in screens follow. On a public page it goes to the same page in the other language; elsewhere it reloads in place.
// ponytail: without JavaScript it goes to the home page in the other language, and the cookie isn't set.
export default function LangSwitch({ lang, className }: { lang: "en" | "hi"; className: string }) {
  const next = lang === "hi" ? "en" : "hi";
  return (
    <a href={localize(next, "/")} lang={next} className={className} onClick={(e) => {
      e.preventDefault();
      const here = stripHi(location.pathname) + location.search + location.hash;
      document.cookie = `lang=${next}; path=/; max-age=31536000; samesite=lax`;
      location.assign(isLocalized(here) ? localize(next, here) : here);
    }}>{next === "hi" ? "हिन्दी" : "English"}</a>
  );
}
