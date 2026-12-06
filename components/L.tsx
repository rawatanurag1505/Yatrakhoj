import NextLink from "next/link";
import type { ComponentProps } from "react";
import { getLang } from "@/lib/lang";
import { localize } from "@/lib/langurl";

// next/link that keeps Hindi readers inside /hi/... on public pages (and leaves every other link alone)
export default async function Link({ href, ...rest }: ComponentProps<typeof NextLink>) {
  return <NextLink href={typeof href === "string" ? localize(await getLang(), href) : href} {...rest} />;
}
