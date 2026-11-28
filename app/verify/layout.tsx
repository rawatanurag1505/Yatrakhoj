import Link from "next/link";
import { requireVerifier } from "@/lib/admin";

export const metadata = { title: "Verification", robots: { index: false, follow: false } };

export default async function VerifyLayout({ children }: { children: React.ReactNode }) {
  const u = await requireVerifier();
  return (
    <div className="shell max-w-6xl py-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <p className="eyebrow">Verification</p>
        <nav className="-mx-1 flex gap-1 rounded-full border border-gray-200 bg-white p-1 text-sm">
          <Link href="/verify" className="rounded-full px-3.5 py-1.5 text-gray-600 hover:bg-gray-100 hover:text-ink">Queue</Link>
          {u.isAdmin && <Link href="/admin" className="rounded-full px-3.5 py-1.5 text-gray-600 hover:bg-gray-100 hover:text-ink">Admin</Link>}
        </nav>
      </div>
      {children}
    </div>
  );
}
