"use client";
import NextLink from "next/link";
import { usePathname } from "next/navigation";

// A header link that shows which section you are in. Pass an already localized href.
export default function NavLink({ href, exact, className, children }: { href: string; exact?: boolean; className: string; children: React.ReactNode }) {
  const path = usePathname();
  const on = !/[?#]/.test(href) && (path === href || (!exact && path.startsWith(`${href}/`)));
  return <NextLink href={href} aria-current={on ? "page" : undefined} className={className}>{children}</NextLink>;
}
