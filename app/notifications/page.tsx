import Link from "next/link";
import { revalidatePath } from "next/cache";
import { inbox, markAllRead } from "@/lib/inbox";
import { requireUser } from "@/lib/session";
export const dynamic = "force-dynamic";
export const metadata = { title: "Notifications", robots: { index: false } };

async function readAll() {
  "use server";
  await markAllRead((await requireUser("/notifications")).id);
  revalidatePath("/", "layout");
}

export default async function Notifications() {
  const u = await requireUser("/notifications"), list = await inbox(u.id);
  return (
    <main className="shell max-w-3xl space-y-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.035em] md:text-4xl">Notifications</h1>
        <div className="flex items-center gap-3 text-sm"><Link href="/dashboard/notifications" className="underline">Settings</Link>
          {list.some((n) => !n.readAt) && <form action={readAll}><button className="btn-ghost h-9 px-4">Mark all as read</button></form>}</div>
      </div>
      {list.length ? <ul className="divide-y divide-gray-200 rounded-[1.25rem] border border-gray-200/80 bg-white text-sm">{list.map((n) => (
        <li key={n.id} className={`p-4 ${n.readAt ? "" : "bg-pine-50"}`}><Link href={n.href} className={`hover:underline ${n.readAt ? "" : "font-bold text-pine-800"}`}>{!n.readAt && <span className="sr-only">Unread: </span>}{n.text}</Link>
          <p className="text-xs text-gray-500">{n.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</p></li>))}</ul>
        : <p className="text-sm text-gray-600">Nothing yet. New enquiries, reviews, replies and listing decisions show up here.</p>}
    </main>
  );
}
