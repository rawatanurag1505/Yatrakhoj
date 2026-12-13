import { Plus } from "@phosphor-icons/react/dist/ssr";
import Drawer from "@/components/Drawer";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { addPhotos, makeCover as cover, mediaOf, movePhotoUp, removePhoto, setAlt } from "@/lib/media";
import { planLimits } from "@/lib/limits";
import { photoUrl } from "@/lib/photos";
import { currentUser } from "@/lib/session";

// The rules live in lib/media.ts; each action there re-loads the business through ownBusinesses() (RBAC-04)
const myBusiness = async (id: number) => { const user = await currentUser(); return user && mediaOf(user, id); };
const back = (id: number, msg = ""): never => redirect(`/dashboard/${id}?s=media${msg ? `&msg=${encodeURIComponent(msg)}` : ""}#photos`);
const done = (id: number, r: { ok: boolean; message: string; notFound?: boolean }): never => { revalidatePath(`/dashboard/${id}`); return back(id, r.notFound ? "" : r.message); };

async function upload(fd: FormData) {
  "use server";
  const id = Number(fd.get("bid")), user = await currentUser();
  if (user) done(id, await addPhotos(user, id, fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0), String(fd.get("alt") ?? "")));
}

async function makeCover(fd: FormData) {
  "use server";
  const id = Number(fd.get("bid")), user = await currentUser();
  if (user) done(id, await cover(user, id, Number(fd.get("pid"))));
}

async function remove(fd: FormData) {
  "use server";
  const id = Number(fd.get("bid")), user = await currentUser();
  if (user) done(id, await removePhoto(user, id, Number(fd.get("pid")), String(fd.get("reason") ?? "")));
}

async function up(fd: FormData) {
  "use server";
  const id = Number(fd.get("bid")), user = await currentUser();
  if (user) done(id, await movePhotoUp(user, id, Number(fd.get("pid"))));
}

async function describe(fd: FormData) {
  "use server";
  const id = Number(fd.get("bid")), user = await currentUser();
  if (user) done(id, await setAlt(user, id, Number(fd.get("pid")), String(fd.get("alt") ?? "")));
}

export default async function Photos({ id }: { id: number }) {
  const b = await myBusiness(id);
  if (!b) return null;
  const limit = (await planLimits(b.plan)).photos, me = await currentUser(), why = !!me?.isAdmin && b.ownerId !== me.id;
  return (
    <section id="photos" className="scroll-mt-24 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight">Photos ({b.photos.length}/{limit})</h2>
        {b.photos.length < limit && <Drawer label="Add photos" primary icon={<Plus size={16} />}>
          <form action={upload} className="space-y-4">
          <input type="hidden" name="bid" value={id} />
          <label className="block space-y-1 text-sm font-semibold text-gray-700"><span className="block">Choose photos</span><input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple required /></label>
          <label className="block space-y-1 text-sm font-semibold text-gray-700"><span className="block">Photo description (optional)</span><input name="alt" maxLength={150} placeholder="Describe the photos (optional, helps search and screen readers)" className="w-full rounded-2xl border border-gray-200/80 bg-white p-3 text-sm" /></label>
          <p className="text-xs text-gray-500">JPG, PNG or WebP, up to 10 MB, at least 800 px wide. Location data is removed automatically.</p>
          <button className="btn-primary h-11 w-full">Upload</button>
        </form>
        </Drawer>}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {b.photos.map((p, i) => (
          <div key={p.id} className="space-y-1">
            <img src={photoUrl(p.file, true)} alt={p.alt} className="aspect-[4/3] w-full rounded object-cover" />
            <form action={describe} className="flex gap-1 text-xs"><input type="hidden" name="bid" value={id} /><input type="hidden" name="pid" value={p.id} />
              <input key={p.alt} name="alt" defaultValue={p.alt} required maxLength={150} aria-label="Photo description" className="h-7 min-w-0 flex-1 px-2" /><button className="underline">Save</button></form>
            <div className="flex flex-wrap gap-2 text-xs">
              {i === 0 ? <span className="font-semibold">Cover</span> : (
                <form action={makeCover}><input type="hidden" name="bid" value={id} /><input type="hidden" name="pid" value={p.id} /><button className="underline">Make cover</button></form>
              )}
              <form action={remove}><input type="hidden" name="bid" value={id} /><input type="hidden" name="pid" value={p.id} />{why && <input name="reason" required maxLength={300} placeholder="Why remove it?" aria-label="Reason" className="mr-1 h-7 w-32 px-2" />}<button className="text-red-600 underline">Delete</button></form>
              {i > 0 && <form action={up}><input type="hidden" name="bid" value={id} /><input type="hidden" name="pid" value={p.id} /><button className="underline">Move earlier</button></form>}
            </div>
          </div>
        ))}
      </div>
      {b.photos.length >= limit && <p className="text-sm">Photo limit reached for the {b.plan} plan. Upgrade to add more.</p>}
    </section>
  );
}
