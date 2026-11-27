import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/admin";
import { db } from "@/lib/db";
import { deletePhotoFiles, PHOTO_LIMIT, photoUrl, processPhoto } from "@/lib/photos";
import { currentUser, ownBusinesses } from "@/lib/session";

// Every action re-loads the business through ownBusinesses(), so a forged id can't touch someone else's photos (RBAC-04)
async function myBusiness(id: number) {
  const user = await currentUser();
  return user && db.business.findFirst({ where: { id, ...ownBusinesses(user, "photos") }, include: { photos: { orderBy: { position: "asc" } }, category: true, destination: true } });
}
const back = (id: number, msg = ""): never => redirect(`/dashboard/${id}${msg ? `?msg=${encodeURIComponent(msg)}` : ""}#photos`);

async function upload(fd: FormData) {
  "use server";
  const id = Number(fd.get("bid")), b = await myBusiness(id);
  if (!b) return;
  const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  const room = (PHOTO_LIMIT[b.plan] ?? 0) - b.photos.length; // MEDIA-03
  if (files.length > room) back(id, `Your ${b.plan} plan allows ${PHOTO_LIMIT[b.plan]} photos. Upgrade to add more.`);
  const alt = String(fd.get("alt") ?? "").trim() || `${b.name}, ${b.category.name} in ${b.destination.name}`; // MEDIA-10 default alt
  let position = b.photos.length;
  for (const f of files) {
    try {
      const file = await processPhoto(Buffer.from(await f.arrayBuffer()));
      await db.photo.create({ data: { businessId: id, file, alt, position: position++ } });
    } catch (e) {
      back(id, `${f.name}: ${(e as Error).message}`);
    }
  }
  revalidatePath(`/dashboard/${id}`);
  back(id, `${files.length} photo(s) uploaded.`);
}

async function makeCover(fd: FormData) {
  "use server";
  const id = Number(fd.get("bid")), b = await myBusiness(id);
  if (!b) return;
  const pid = Number(fd.get("pid"));
  const order = [pid, ...b.photos.map((p) => p.id).filter((x) => x !== pid)];
  if (order.length !== b.photos.length) return; // pid isn't one of this business's photos
  await db.$transaction(order.map((x, i) => db.photo.update({ where: { id: x }, data: { position: i } })));
  back(id);
}

// MEDIA-09: admins reach this through the same dashboard, since ownBusinesses() lets them see every business
async function remove(fd: FormData) {
  "use server";
  const id = Number(fd.get("bid")), b = await myBusiness(id);
  const p = b?.photos.find((x) => x.id === Number(fd.get("pid")));
  if (!p) return;
  await db.photo.delete({ where: { id: p.id } });
  const user = await currentUser();
  if (user?.isAdmin && b?.ownerId !== user.id) await audit(user.id, "photo.delete", `business:${id}`, `photo:${p.id}`);
  await deletePhotoFiles(p.file);
  back(id);
}

export default async function Photos({ id }: { id: number }) {
  const b = await myBusiness(id);
  if (!b) return null;
  const limit = PHOTO_LIMIT[b.plan] ?? 0;
  return (
    <section id="photos" className="scroll-mt-24 space-y-4">
      <h2 className="text-xl font-semibold tracking-tight">Photos ({b.photos.length}/{limit})</h2>
      <div className="grid grid-cols-3 gap-2">
        {b.photos.map((p, i) => (
          <div key={p.id} className="space-y-1">
            <img src={photoUrl(p.file, true)} alt={p.alt} className="aspect-[4/3] w-full rounded object-cover" />
            <div className="flex gap-2 text-xs">
              {i === 0 ? <span className="font-semibold">Cover</span> : (
                <form action={makeCover}><input type="hidden" name="bid" value={id} /><input type="hidden" name="pid" value={p.id} /><button className="underline">Make cover</button></form>
              )}
              <form action={remove}><input type="hidden" name="bid" value={id} /><input type="hidden" name="pid" value={p.id} /><button className="text-red-600 underline">Delete</button></form>
            </div>
          </div>
        ))}
      </div>
      {b.photos.length < limit ? (
        <form action={upload} className="space-y-2 rounded-2xl border border-gray-200/80 bg-white p-4">
          <input type="hidden" name="bid" value={id} />
          <input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple required />
          <input name="alt" maxLength={150} placeholder="Describe the photos (optional, helps search and screen readers)" className="w-full rounded-2xl border border-gray-200/80 bg-white p-3 text-sm" />
          <p className="text-xs text-gray-500">JPG, PNG or WebP, up to 10 MB, at least 800 px wide. Location data is removed automatically.</p>
          <button className="btn-primary">Upload</button>
        </form>
      ) : <p className="text-sm">Photo limit reached for the {b.plan} plan. Upgrade to add more.</p>}
    </section>
  );
}
