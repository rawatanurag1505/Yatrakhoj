"use client";
import { usePathname } from "next/navigation";

export default function HeaderSearch({ children }: { children: React.ReactNode }) {
  const path = usePathname().replace(/^\/hi(?=\/|$)/, "") || "/";
  return path === "/" || /^\/(search|dashboard|admin|verify|sales|login|register)(\/|$)/.test(path) ? null : <>{children}</>;
}
