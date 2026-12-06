import Link from "@/components/L";

// The YatraKhoj "Y": a valley between two mountain arms with the sun rising in the notch, a hiker at its foot.
export function Mark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <defs>
        <clipPath id="yk-y"><path d="M3 5.5Q3 4 4.5 4H14.2Q15.3 4 15.9 5L24 18.6L32.1 5Q32.7 4 33.8 4H43.5Q45 4 44.2 5.3L29.5 28V44.5H18.5V28L3.8 5.3Q3 4 3 5.5Z" /></clipPath>
        <linearGradient id="yk-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8fdbe3" /><stop offset="1" stopColor="#2b9fb5" /></linearGradient>
      </defs>
      <circle cx="24" cy="8.5" r="4.2" fill="#f6b335" />
      <g clipPath="url(#yk-y)">
        <rect width="48" height="48" fill="url(#yk-sky)" />
        <path d="M0 26L10 14L16 20L24 11L32 20L38 14L48 25V48H0Z" fill="#3a9a63" />
        <path d="M0 33L11 23L19 29L29 21L48 31V48H0Z" fill="#1f6b46" />
        <rect x="18.5" y="29" width="11" height="16" fill="#12345a" />
      </g>
      <circle cx="12.6" cy="31.2" r="2.3" fill="#e8641e" />
      <path d="M8.6 44.5L10.2 36.2Q12.6 34.3 15 36.2L16.6 44.5Z" fill="#e8641e" />
      <path d="M8.2 37.2Q7.6 41 8.4 43.6H10.4L10.9 37.2Z" fill="#12345a" />
      <path d="M4 45.6H33" stroke="#12345a" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

// The "o" of Khoj is a location pin with sun rays: the search lands somewhere real.
const Pin = () => (
  <svg viewBox="0 0 20 30" className="mx-[0.02em] inline-block h-[1.08em] w-auto align-[-0.12em]" aria-hidden>
    <defs><linearGradient id="yk-pin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f59e2c" /><stop offset="1" stopColor="#e2541b" /></linearGradient></defs>
    <path d="M10 1.2V3.6M4.4 3.3L5.6 5.2M15.6 3.3L14.4 5.2" stroke="#f59e2c" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M10 29S2 19.6 2 14.2A8 8 0 0 1 18 14.2C18 19.6 10 29 10 29Z" fill="url(#yk-pin)" />
    <circle cx="10" cy="14.2" r="3.2" fill="#fff" />
  </svg>
);

export default function Logo() {
  return (
    <Link href="/" aria-label="YatraKhoj home" className="flex items-end font-extrabold tracking-tight">
      <Mark className="-mr-[6px] size-9 shrink-0" />
      <span className="mb-[1px] text-[21px] leading-none" aria-hidden>
        <span className="text-[#12345a]">atra</span>
        <span className="bg-gradient-to-r from-[#e2541b] to-[#f59e2c] bg-clip-text text-transparent">Kh</span><Pin /><span className="text-[#f59e2c]">j</span>
      </span>
    </Link>
  );
}
