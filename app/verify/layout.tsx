import AdminLayout from "../admin/layout";
import Link from "next/link";
import { requireVerifier } from "@/lib/admin";

export const metadata = { title: "Verification", robots: { index: false, follow: false } };

export default async function VerifyLayout({ children }: { children: React.ReactNode }) {
  const u = await requireVerifier();
  if (u.isAdmin) return <AdminLayout>{children}</AdminLayout>; // same frame as the rest of the admin; verifiers get this plain one
  return (
    <div data-workspace className="shell max-w-6xl py-8">
      <div className="mb-8 flex flex-wrap items-center justify-end gap-4 border-b border-gray-200 pb-4">
        <nav className="-mx-1 flex gap-1 rounded-full border border-gray-200 bg-white p-1 text-sm">
          <Link href="/verify" className="rounded-full px-3.5 py-1.5 text-gray-600 hover:bg-gray-100 hover:text-ink">Queue</Link>
        </nav>
      </div>
      {children}
    </div>
  );
}
