import Link from "next/link";

export default function Logo() {
  return (
  <Link href="/" className="group flex items-center gap-2.5 font-semibold tracking-tight">
    <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
      <rect width="32" height="32" rx="10" fill="var(--color-pine-800)" />
      <path d="M5 24 L12.5 12 L16.5 18 L20 13 L27 24 Z" fill="oklch(94% 0.03 165)" />
      <path d="M12.5 12 L14.6 15.4 L13.2 15 L11.6 16.4 L10.6 15 Z" fill="white" />
    </svg>
    <span className="text-[17px]">Yatra<span className="text-pine-700">Khoj</span></span>
  </Link>
);
}
