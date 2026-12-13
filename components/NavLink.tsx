"use client";
import NextLink from "next/link";
import { usePathname } from "next/navigation";

// A header link that shows which section you are in. Pass an already localized href; `also` is a second path that counts as this section.
export default function NavLink({ href, exact, also, className, children }: { href: string; exact?: boolean; also?: string; className: string; children: React.ReactNode }) {
  const path = usePathname();
  const on = !/[?#]/.test(href) && (path === href || (!exact && path.startsWith(`${href}/`)) || (!!also && path.startsWith(also)));
  return <NextLink href={href} aria-current={on ? "page" : undefined} className={className}>{children}</NextLink>;
}
