import Section from "@/components/Section";
import PageHeader from "@/components/PageHeader";
import { revalidatePath } from "next/cache";
import { audit, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import StatusPill from "@/components/StatusPill";
import SupportThread from "@/components/SupportThread";
import { adminReply, statusOf } from "@/lib/support";
import Act from "../Act";
export const dynamic = "force-dynamic";
export const metadata = { title: "Messages" };

// The contact page form and owners' support requests. Public ones are answered by email, owners' ones right here. Mark one handled once someone has replied; handled ones drop to the bottom.
async function toggle(fd: FormData) {
  "use server";
  const admin = await requireAdmin("messages"), id = Number(fd.get("id")), m = await db.contactMessage.findUnique({ where: { id } });
  if (!m) return;
  await db.contactMessage.update({ where: { id }, data: { handled: !m.handled } });
  await audit(admin.id, "message.handled", `message:${id}`, m.handled ? "reopened" : "handled");
  revalidatePath("/admin/messages");
}

async function answer(fd: FormData) {
  "use server";
  const admin = await requireAdmin("messages"), id = Number(fd.get("id"));
  const m = await adminReply(id, fd.get("body"));
  if (!m) return;
  await audit(admin.id, "message.reply", `message:${id}`, m.subject);
  revalidatePath("/admin/messages");
}

// for spam from the contact form; an owner's support request stays, they see it in their dashboard
async function remove(fd: FormData) {
  "use server";
  const admin = await requireAdmin("messages"), id = Number(fd.get("id"));
  const r = await db.contactMessage.deleteMany({ where: { id, userId: null } });
  if (r.count) await audit(admin.id, "message.delete", `message:${id}`);
  revalidatePath("/admin/messages");
}

export default async function Messages() {
  await requireAdmin("messages");
  const list = await db.contactMessage.findMany({ orderBy: [{ handled: "asc" }, { id: "desc" }], take: 200, include: { replies: { orderBy: { id: "asc" } } } });
  const listings = new Map((await db.business.findMany({ where: { id: { in: list.flatMap((m) => m.businessId ?? []) } }, select: { id: true, name: true, slug: true } })).map((b) => [b.id, b]));
  const waiting = list.filter((m) => !m.handled), done = list.filter((m) => m.handled);
  const row = (m: (typeof list)[number]) => (
    <article key={m.id} className="grid gap-x-6 gap-y-2 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)_auto]">
      <div className="min-w-0 break-words">
        <p className="font-semibold text-gray-900">{m.name}</p>
        {m.userId && <p className="text-xs font-bold text-pine-700">Sent from their account</p>}
        {m.email && <a href={`mailto:${m.email}`} className="block text-xs text-gray-600 underline">{m.email}</a>}
        {m.phone && <p className="font-mono text-xs text-gray-600">{m.phone}</p>}
        <time className="text-xs text-gray-500">{m.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</time>
      </div>
      <div className="min-w-0 break-words">
        <p><b>{m.subject}</b> <span className="text-gray-500">· {m.reason}</span></p>
        {m.businessId && listings.has(m.businessId) && <p className="text-xs"><a href={`/business/${listings.get(m.businessId)!.slug}`} className="text-gray-600 underline">{listings.get(m.businessId)!.name}</a></p>}
        {m.userId ? (
          <div className="mt-2 space-y-2">
            <StatusPill status={statusOf(m)} />
            <SupportThread m={m} you="admin" />
            <form action={answer} className="space-y-2"><input type="hidden" name="id" value={m.id} />
              <textarea name="body" required maxLength={3000} rows={3} aria-label={`Reply to ${m.name}`} placeholder="Your reply. The owner sees it under Support in their dashboard." className="input" />
              <button className="btn-blue h-9 px-4">Send reply</button>
            </form>
          </div>
        ) : <p className="mt-1 whitespace-pre-wrap text-gray-700">{m.message}</p>}
      </div>
      <div className="flex flex-wrap items-start gap-2 md:justify-end">
        <form action={toggle}><input type="hidden" name="id" value={m.id} /><button className="btn-ghost h-9 px-3.5 text-sm">{m.handled ? "Reopen" : m.userId ? "Close without reply" : "Mark handled"}</button></form>
        {!m.userId && <Act action={remove} fields={{ id: m.id }} sure="Delete for good" tone="danger">Delete</Act>}
      </div>
    </article>
  );
  return (
    <div className="space-y-6">
      <PageHeader title="Messages" sub="From the contact page and from business owners' dashboards. Answer owners here; answer the others by email and mark them handled. The latest 200 are shown." />
      <Section title="Waiting for a reply" count={waiting.length} empty={done.length ? "All caught up." : "Nothing yet. Messages sent from the contact page show up here."}>{waiting.map(row)}</Section>
      {!!done.length && <Section title="Handled" count={done.length}>{done.map(row)}</Section>}
    </div>
  );
}
