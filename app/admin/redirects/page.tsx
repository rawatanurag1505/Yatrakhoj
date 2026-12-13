import Section from "@/components/Section";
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
    <main className="space-y-6">
      <PageHeader title="Redirects" sub={<>When a destination, category or listing address no longer exists, visitors are sent on. An address that still works is never redirected. <a href="/sitemap.xml" className="underline">View the sitemap</a>.</>}>
        <Drawer label="Add redirect" primary icon={<Plus size={16} />}>
          <form action={add} className="space-y-4">
            <label className="label">Old address<input name="from" required maxLength={200} placeholder="/old-name" className="input font-mono" /></label>
            <label className="label">Send to<input name="to" required maxLength={200} placeholder="/chopta" className="input font-mono" /></label>
            <button className="btn-primary h-11 w-full">Save redirect</button>
          </form>
        </Drawer>
      </PageHeader>
      {msg && <p role="status" className="notice">{msg}</p>}
      <Section title="Redirects" count={list.length} empty="No redirects yet. Add one after renaming a page, so old links still arrive.">
        {list.map((r) => (
          <div key={r.from} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3">
            <p className="font-mono break-all"><span className="text-gray-500">{r.from}</span> → <span className="text-pine-900">{r.to}</span></p>
            <Act action={remove} fields={{ from: r.from }} tone="danger">Remove</Act>
          </div>
        ))}
      </Section>
    </main>
  );
}
