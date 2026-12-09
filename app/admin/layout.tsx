import { requireAdmin } from "@/lib/admin";
import AdminNav from "./AdminNav";

export const metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="shell grid max-w-7xl gap-6 py-8 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-8">
      <aside className="lg:sticky lg:top-28 lg:self-start"><AdminNav /></aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
