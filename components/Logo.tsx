import Image from "next/image";
import Link from "@/components/L";

// The YatraKhoj logo (supplied artwork, background removed): public/brand/yatrakhoj-logo.png, 720x261.
export default function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" aria-label="YatraKhoj home" className={`flex items-center ${className}`}>
      <Image src="/brand/yatrakhoj-logo.png" alt="YatraKhoj" width={720} height={261} priority className="h-12 w-auto" />
    </Link>
  );
}
