"use server";
import { notFound, redirect } from "next/navigation";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { canAccess } from "@/lib/roles";
import { restoreRevision, savePost, schemaExtraProblem, startHindi, STATUSES, type PostStatus } from "@/lib/blog";
import { deletePhotoFiles, photoUrl, processPhoto } from "@/lib/photos";
import { db } from "@/lib/db";

const day = (v: FormDataEntryValue | null) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? new Date(`${v}T00:00:00+05:30`) : null);

// a picture inside the article text: returns its address, or the reason it was refused
// ponytail: a picture removed from the text (or from a deleted post) stays on disk; sweep unused /media files if it ever matters
export async function bodyImage(f: FormData): Promise<{ src: string } | { error: string }> {
  const u = await requireAdmin("any");
  if (!canAccess(u, "posts") && !canAccess(u, "pages")) notFound(); // shared by the post and page editors
  const file = f.get("image");
  if (!(file instanceof File) || !file.size) return { error: "Choose a picture." };
  try { return { src: photoUrl(await processPhoto(Buffer.from(await file.arrayBuffer()), 400)) }; }
  catch (e) { return { error: (e as Error).message }; }
}

// create (no id) or edit; returns to the editor so the admin sees what was saved
export async function save(f: FormData) {
  const admin = await requireAdmin("posts"), id = Number(f.get("id")) || null, s = (k: string) => String(f.get(k) ?? "");
  const file = f.get("image");
  let image: string | undefined;
  if (file instanceof File && file.size) {
    try { image = await processPhoto(Buffer.from(await file.arrayBuffer())); }
    catch (e) { redirect(`/admin/posts/${id ?? "new"}?err=${encodeURIComponent((e as Error).message)}`); }
  }
  const before = id ? await db.post.findUnique({ where: { id }, select: { image: true } }) : null;
  const status = s("status") as PostStatus;
  const bad = schemaExtraProblem(s("schemaExtra"));
  if (bad) redirect(`/admin/posts/${id ?? "new"}?err=${encodeURIComponent(bad)}`);
  let bylineId = Number(f.get("bylineId")) || null;
  if (bylineId && !(await db.author.findUnique({ where: { id: bylineId }, select: { id: true } }))) bylineId = null;
  const post = await savePost(id, {
    image, bylineId, tags: s("tags"), seoTitle: s("seoTitle").trim().slice(0, 70) || null, related: s("related"),
    metaDescription: s("metaDescription"), keywords: s("keywords"), h1: s("h1"), imageAlt: s("imageAlt"), schemaType: s("schemaType"), schemaExtra: s("schemaExtra"), faqs: s("faqs"),
    title: s("title"), slug: s("slug") || s("title"), excerpt: s("excerpt"), body: s("body"),
    destinationId: Number(f.get("destinationId")) || null, kind: s("kind"), status: status in STATUSES ? status : "draft", publishedAt: day(f.get("publishedAt")),
  }, admin.id);
  // the picture that was replaced, or the new one if nothing was saved
  const unused = post ? image && before?.image : image;
  if (unused) await deletePhotoFiles(unused);
  if (!post) redirect(id ? `/admin/posts/${id}?err=Needs+a+title,+text+and+a+slug+nobody+else+uses` : "/admin/posts?err=Needs+a+title,+text+and+a+slug+nobody+else+uses");
  await audit(admin.id, id ? "post.edit" : "post.create", `post:${post.id}`, `${post.title} · ${post.status}`);
  redirect(`/admin/posts/${post.id}`);
}

export async function hindi(f: FormData) {
  const admin = await requireAdmin("posts"), p = await startHindi(Number(f.get("id")), admin.id);
  if (!p) redirect(`/admin/posts/${Number(f.get("id"))}?err=Already+has+a+Hindi+version`);
  await audit(admin.id, "post.hindi", `post:${p.id}`, p.title);
  redirect(`/admin/posts/${p.id}`);
}

export async function restore(f: FormData) {
  const admin = await requireAdmin("posts"), p = await restoreRevision(Number(f.get("revisionId")), admin.id);
  if (!p) redirect("/admin/posts");
  await audit(admin.id, "post.restore", `post:${p.id}`, `revision ${f.get("revisionId")}`);
  redirect(`/admin/posts/${p.id}`);
}

export async function remove(f: FormData) {
  const admin = await requireAdmin("posts"), id = Number(f.get("id"));
  const p = await db.post.findUnique({ where: { id }, include: { translation: true } });
  if (!p) redirect("/admin/posts");
  if (!reason(f)) redirect(`/admin/posts/${id}?err=Say+why`);
  if (p.translation) redirect(`/admin/posts/${id}?err=Delete+the+Hindi+version+first`);
  await db.post.delete({ where: { id } });
  if (p.image) await deletePhotoFiles(p.image);
  await audit(admin.id, "post.delete", `post:${id}`, `${p.title} · ${reason(f)}`);
  redirect("/admin/posts");
}
