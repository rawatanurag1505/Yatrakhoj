"use server";
import { redirect } from "next/navigation";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { linksFromForm } from "@/lib/authors";
import { db } from "@/lib/db";
import { deletePhotoFiles, processPhoto } from "@/lib/photos";

// create (no id) or edit an author
export async function saveAuthor(f: FormData) {
  const admin = await requireAdmin("posts"), id = Number(f.get("id")) || null, s = (k: string) => String(f.get(k) ?? "").trim();
  const back = (err: string) => redirect(`/admin/authors/${id ?? "new"}?err=${encodeURIComponent(err)}`);
  if (!s("name")) back("Write the author's name");
  const old = id ? await db.author.findUnique({ where: { id } }) : null;
  if (id && !old) redirect("/admin/authors");
  let photo: string | null | undefined;
  const file = f.get("photo");
  if (file instanceof File && file.size) {
    try { photo = await processPhoto(Buffer.from(await file.arrayBuffer()), 200); } catch (e) { back((e as Error).message); }
  } else if (f.get("removePhoto")) photo = null;
  const data = { name: s("name").slice(0, 80), bio: s("bio").slice(0, 600), links: linksFromForm(f), ...(photo !== undefined && { photo }) };
  const a = id ? await db.author.update({ where: { id }, data }) : await db.author.create({ data });
  if (photo !== undefined && old?.photo) await deletePhotoFiles(old.photo); // the picture that was replaced or removed
  await audit(admin.id, id ? "author.edit" : "author.create", `author:${a.id}`, a.name);
  redirect(`/admin/authors/${a.id}`);
}

export async function removeAuthor(f: FormData) {
  const admin = await requireAdmin("posts"), id = Number(f.get("id"));
  const a = await db.author.findUnique({ where: { id } });
  if (!a) redirect("/admin/authors");
  if (!reason(f)) redirect(`/admin/authors/${id}?err=Say+why`);
  await db.author.delete({ where: { id } }); // articles keep their text and lose the byline
  if (a.photo) await deletePhotoFiles(a.photo);
  await audit(admin.id, "author.delete", `author:${id}`, `${a.name} · ${reason(f)}`);
  redirect("/admin/authors");
}
