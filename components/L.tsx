"use client";
import NextLink from "next/link";
import { createContext, useContext, type ComponentProps, type ReactNode } from "react";
import type { Lang } from "@/lib/i18n";
import { localize } from "@/lib/langurl";

const LinkLang = createContext<Lang>("en");
export const LangProvider = ({ lang, children }: { lang: Lang; children: ReactNode }) => <LinkLang value={lang}>{children}</LinkLang>;

// next/link that keeps Hindi readers inside /hi/... on public pages (and leaves every other link alone).
// A client component on purpose: as an async server component each link reached the browser as a still-loading slot, and React 19.2's
// replay of the element around it failed hydration.
export default function Link({ href, ...rest }: ComponentProps<typeof NextLink>) {
  const lang = useContext(LinkLang);
  return <NextLink href={typeof href === "string" ? localize(lang, href) : href} {...rest} />;
}
