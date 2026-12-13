import Section from "@/components/Section";
import PageHeader from "@/components/PageHeader";
import { revalidatePath } from "next/cache";
import { audit, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";
export const metadata = { title: "Messages" };

// The contact page form. Mark one handled once someone has replied; handled ones drop to the bottom.
async function toggle(fd: FormData) {
  "use server";
  const admin = await requireAdmin("messages"), id = Number(fd.get("id")), m = await db.contactMessage.findUnique({ where: { id } });
  if (!m) return;
  await db.contactMessage.update({ where: { id }, data: { handled: !m.handled } });
  await audit(admin.id, "message.handled", `message:${id}`, m.handled ? "reopened" : "handled");
  revalidatePath("/admin/messages");
}

export default async function Messages() {
  await requireAdmin("messages");
  const list = await db.contactMessage.findMany({ orderBy: [{ handled: "asc" }, { id: "desc" }], take: 200 });
  const waiting = list.filter((m) => !m.handled), done = list.filter((m) => m.handled);
  const row = (m: (typeof list)[number]) => (
    <article key={m.id} className="grid gap-x-6 gap-y-2 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)_auto]">
      <div className="min-w-0 break-words">
        <p className="font-semibold text-gray-900">{m.name}</p>
        <a href={`mailto:${m.email}`} className="block text-xs text-gray-600 underline">{m.email}</a>
        {m.phone && <p className="font-mono text-xs text-gray-600">{m.phone}</p>}
        <time className="text-xs text-gray-500">{m.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</time>
      </div>
      <div className="min-w-0 break-words">
        <p><b>{m.subject}</b> <span className="text-gray-500">· {m.reason}</span></p>
        <p className="mt-1 whitespace-pre-wrap text-gray-700">{m.message}</p>
      </div>
      <form action={toggle} className="md:justify-self-end"><input type="hidden" name="id" value={m.id} /><button className="btn-ghost h-9 px-3.5 text-sm">{m.handled ? "Reopen" : "Mark handled"}</button></form>
    </article>
  );
  return (
    <div className="space-y-6">
      <PageHeader title="Messages" sub="Sent from the contact page. Mark one handled once someone has replied. The latest 200 are shown." />
      <Section title="Waiting for a reply" count={waiting.length} empty={done.length ? "All caught up." : "Nothing yet. Messages sent from the contact page show up here."}>{waiting.map(row)}</Section>
      {!!done.length && <Section title="Handled" count={done.length}>{done.map(row)}</Section>}
    </div>
  );
}
