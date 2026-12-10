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
  return (
    <div className="space-y-6">
      <div><h1 className="text-pine-800 text-2xl font-extrabold tracking-[-0.03em]">Messages</h1>
        <p className="text-sm text-gray-600">{list.filter((m) => !m.handled).length} waiting for a reply. Latest 200 shown.</p></div>
      {list.length === 0 && <p className="text-sm text-gray-500">Nothing yet. Messages sent from the contact page show up here.</p>}
      <ul className="space-y-3">{list.map((m) => (
        <li key={m.id} className={`panel space-y-2 p-4 text-sm ${m.handled ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p><b>{m.subject}</b> <span className="text-gray-500">· {m.reason}</span></p>
            <span className="text-xs text-gray-500">{m.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</span>
          </div>
          <p className="whitespace-pre-wrap text-gray-700">{m.message}</p>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
            <span>{m.name} · <a href={`mailto:${m.email}`} className="underline">{m.email}</a>{m.phone && ` · ${m.phone}`}</span>
            <form action={toggle}><input type="hidden" name="id" value={m.id} /><button className="btn-ghost h-8 px-3 text-xs">{m.handled ? "Reopen" : "Mark handled"}</button></form>
          </div>
        </li>))}
      </ul>
    </div>
  );
}
