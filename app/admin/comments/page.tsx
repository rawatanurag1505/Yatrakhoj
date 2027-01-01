import { revalidatePath } from "next/cache";
import PageHeader from "@/components/PageHeader";
import Section from "@/components/Section";
import { audit, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import Act from "../Act";
export const dynamic = "force-dynamic";
export const metadata = { title: "Comments" };

async function approve(fd: FormData) {
  "use server";
  const admin = await requireAdmin("posts"), id = Number(fd.get("id"));
  const r = await db.comment.updateMany({ where: { id, status: "pending" }, data: { status: "published" } });
  if (r.count) await audit(admin.id, "comment.approve", `comment:${id}`);
  revalidatePath("/admin/comments");
}

async function remove(fd: FormData) {
  "use server";
  const admin = await requireAdmin("posts"), id = Number(fd.get("id"));
  const r = await db.comment.deleteMany({ where: { id } });
  if (r.count) await audit(admin.id, "comment.delete", `comment:${id}`);
  revalidatePath("/admin/comments");
}

export default async function CommentsAdmin() {
  await requireAdmin("posts");
  const find = (status: string) => db.comment.findMany({ where: { status }, orderBy: { id: "desc" }, take: 200, include: { post: { select: { title: true, slug: true } } } });
  const [waiting, live] = await Promise.all([find("pending"), find("published")]);
  const row = (c: (typeof live)[number]) => (
    <article key={c.id} className="grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
      <div className="min-w-0 space-y-1 break-words">
        <p><b className="text-pine-900">{c.name}</b> on <a href={`/blog/${c.post.slug}#comments`} className="underline">{c.post.title}</a> <time className="text-xs text-gray-500">{c.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</time></p>
        <p className="max-w-[65ch] whitespace-pre-wrap text-gray-700">{c.text}</p>
      </div>
      <div className="flex flex-wrap items-start gap-2 md:justify-end">
        {c.status === "pending" && <Act action={approve} fields={{ id: c.id }} tone="go">Approve</Act>}
        <Act action={remove} fields={{ id: c.id }} sure="Delete for good" tone="danger">Delete</Act>
      </div>
    </article>
  );
  return (
    <div className="space-y-6">
      <PageHeader title="Comments" sub="Comments on blog articles. Deleting one cannot be undone. The latest 200 of each are shown." />
      <Section title="Waiting for approval" count={waiting.length} empty="Nothing is waiting.">{waiting.map(row)}</Section>
      <Section title="On the site" count={live.length} empty="No comments on the site yet.">{live.map(row)}</Section>
    </div>
  );
}
