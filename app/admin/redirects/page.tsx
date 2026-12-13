import { Plus } from "@phosphor-icons/react/dist/ssr";
import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import { redirect } from "next/navigation";
import { audit, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { isPath } from "@/lib/redirects";
import Act from "../Act";
export const dynamic = "force-dynamic";

const back = (msg: string): never => redirect(`/admin/redirects?msg=${encodeURIComponent(msg)}`);

async function add(fd: FormData) {
  "use server";
  const admin = await requireAdmin("seo"), from = String(fd.get("from") ?? "").trim(), to = String(fd.get("to") ?? "").trim();
  if (!isPath(from) || !isPath(to) || from === to) back("Both addresses start with / and must differ, e.g. /old-name to /chopta.");
  await db.redirect.upsert({ where: { from }, create: { from, to }, update: { to } });
  await audit(admin.id, "redirect.save", `redirect:${from}`, to);
  back("Saved.");
}

async function remove(fd: FormData) {
  "use server";
  const admin = await requireAdmin("seo"), from = String(fd.get("from"));
  await db.redirect.deleteMany({ where: { from } });
  await audit(admin.id, "redirect.remove", `redirect:${from}`);
  back("Removed.");
}

export default async function Redirects({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin("seo");
  const { msg } = await searchParams, list = await db.redirect.findMany({ orderBy: { createdAt: "desc" } });
  return (
    <main className="space-y-5">
      <PageHeader title="Redirects" sub={<>When a destination, category or listing address no longer exists, visitors are sent on. An address that still works is never redirected. <a href="/sitemap.xml" className="underline">View the sitemap</a>.</>}>
        <Drawer label="Add redirect" primary icon={<Plus size={16} />}>
          <form action={add} className="space-y-4">
        <label className="label">Old address<input name="from" required maxLength={200} placeholder="/old-name" className="input h-9" /></label>
        <label className="label">Send to<input name="to" required maxLength={200} placeholder="/chopta" className="input h-9" /></label>
        <button className="btn-primary h-9 px-4">Save</button>
      </form>
        </Drawer>
      </PageHeader>
      {msg && <p role="status" className="notice">{msg}</p>}
      <ul className="divide-y divide-gray-200 rounded-[1.25rem] border border-gray-200/80 bg-white text-sm">{list.map((r) => (
        <li key={r.from} className="flex flex-wrap items-center justify-between gap-3 p-3"><span className="font-mono">{r.from} → {r.to}</span><Act action={remove} fields={{ from: r.from }} className="bg-red-700">Remove</Act></li>))}</ul>
    </main>
  );
}
