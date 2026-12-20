import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { NETWORKS, parseLinks } from "@/lib/authors";
import { db } from "@/lib/db";
import { photoUrl } from "@/lib/photos";
import Act from "../../Act";
import { removeAuthor, saveAuthor } from "../actions";
export const dynamic = "force-dynamic";

export default async function AuthorEditor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  await requireAdmin("posts");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const a = id === "new" ? null : await db.author.findUnique({ where: { id: Number(id) || 0 }, include: { _count: { select: { posts: true } } } });
  if (id !== "new" && !a) notFound();
  const links = parseLinks(a?.links ?? "");
  return (
    <div className="max-w-3xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{a ? `Edit ${a.name}` : "New author"}</h1>
        <Link href="/admin/authors" className="text-sm font-semibold text-pine-700 underline">All authors</Link>
      </div>
      {sp.err && <p role="alert" className="notice border-red-200 bg-red-50 text-red-800">{sp.err}</p>}
      <form action={saveAuthor} className="panel grid gap-4 p-6">
        {a && <input type="hidden" name="id" value={a.id} />}
        <div className="field"><label className="label" htmlFor="n">Name</label><input id="n" name="name" required maxLength={80} defaultValue={a?.name} className="input" /></div>
        <div className="field"><label className="label" htmlFor="p">Profile photo (JPG, PNG or WebP, at least 200 px)</label>
          {a?.photo && <div className="flex items-center gap-3"><img src={photoUrl(a.photo, true)} alt="Current profile photo" className="size-20 rounded-full object-cover" />
            <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" name="removePhoto" /> Remove this photo</label></div>}
          <input id="p" type="file" name="photo" accept="image/jpeg,image/png,image/webp" />
          <p className="hint">Shown round, so a face centred in a square-ish picture works best.</p></div>
        <div className="field"><label className="label" htmlFor="b">Short bio</label><textarea id="b" name="bio" rows={4} maxLength={600} defaultValue={a?.bio} placeholder="A trekker and travel writer from Rudraprayag who has walked the Kedarnath route 12 times." className="input" /><p className="hint">Up to 600 characters.</p></div>
        <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="label mb-2">Social media links (full https:// addresses)</legend>
          {NETWORKS.map(([k, label]) => (
            <div key={k} className="field"><label className="label" htmlFor={"l" + k}>{label}</label><input id={"l" + k} name={"link_" + k} type="url" maxLength={300} defaultValue={links[k] ?? ""} placeholder="https://" className="input" /></div>
          ))}
        </fieldset>
        <button className="btn-primary h-10 w-fit">Save</button>
      </form>
      {a && <Act action={removeAuthor} fields={{ id: a.id }} ask={`Why delete? (${a._count.posts} article${a._count.posts === 1 ? "" : "s"} will lose the byline)`} tone="danger">Delete author</Act>}
    </div>
  );
}
