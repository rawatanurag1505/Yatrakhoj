import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/admin";
import { db } from "@/lib/db";
import { currentUser, ownBusinesses } from "@/lib/session";
import { deleteVideoFiles, parseLink, posterUrl, VIDEO_LIMIT } from "@/lib/videos";

// Same rule as Photos: every action re-loads the business through ownBusinesses() (RBAC-04)
async function myBusiness(id: number) {
  const user = await currentUser();
  return user && db.business.findFirst({ where: { id, ...ownBusinesses(user, "photos") }, include: { videos: { orderBy: { createdAt: "asc" } } } });
}
const back = (id: number, msg = ""): never => redirect(`/dashboard/${id}${msg ? `?msg=${encodeURIComponent(msg)}` : ""}#videos`);

// MEDIA-04
async function addLink(fd: FormData) {
  "use server";
  const id = Number(fd.get("bid")), b = await myBusiness(id);
  if (!b) return;
  if (b.videos.length >= (VIDEO_LIMIT[b.plan] ?? 0)) back(id, `Your ${b.plan} plan allows ${VIDEO_LIMIT[b.plan] ?? 0} video(s). Upgrade to add more.`);
  const link = parseLink(String(fd.get("url") ?? ""));
  if (!link) back(id, "Paste a YouTube video or Instagram post/reel link.");
  await db.video.create({ data: { businessId: id, ...link!, title: String(fd.get("title") ?? "").trim().slice(0, 150) || `${b.name} video` } });
  revalidatePath(`/dashboard/${id}`);
  back(id, "Video added.");
}

// works in any state, so a video stuck in processing after a restart can still be removed
async function remove(fd: FormData) {
  "use server";
  const id = Number(fd.get("bid")), b = await myBusiness(id);
  const v = b?.videos.find((x) => x.id === Number(fd.get("vid")));
  if (!v) return;
  await db.video.delete({ where: { id: v.id } });
  const user = await currentUser();
  if (user?.isAdmin && b?.ownerId !== user.id) await audit(user.id, "video.delete", `business:${id}`, `video:${v.id}`);
  if (v.kind === "upload" && v.ref) await deleteVideoFiles(v.ref); // the queued original or the converted files; a job mid-conversion notices and cleans up
  back(id);
}

const label = { youtube: "YouTube", instagram: "Instagram", upload: "Uploaded" } as Record<string, string>;
const state = { queued: "Processing…", processing: "Processing…", failed: "Couldn't process this file. Delete it and try another MP4." } as Record<string, string>;

export default async function Videos({ id }: { id: number }) {
  const b = await myBusiness(id);
  if (!b) return null;
  const limit = VIDEO_LIMIT[b.plan] ?? 0, room = b.videos.length < limit;
  return (
    <section id="videos" className="scroll-mt-24 space-y-4">
      <h2 className="text-xl font-semibold tracking-tight">Videos ({b.videos.length}/{limit})</h2>
      {!!b.videos.length && <ul className="divide-y divide-gray-200 rounded-2xl border border-gray-200/80 bg-white text-sm">{b.videos.map((v) => (
        <li key={v.id} className="flex items-center gap-3 p-3">
          {v.kind === "upload" && v.status === "ready" ? <img src={posterUrl(v.ref)} alt="" className="h-12 w-20 rounded object-cover" /> : <span className="grid h-12 w-20 place-items-center rounded bg-gray-100 text-xs text-gray-500">{label[v.kind]}</span>}
          <div className="min-w-0 flex-1"><p className="truncate font-medium">{v.title}</p><p className={`text-xs ${v.status === "failed" ? "text-red-700" : "text-gray-500"}`}>{state[v.status] ?? label[v.kind]}</p></div>
          <form action={remove}><input type="hidden" name="bid" value={id} /><input type="hidden" name="vid" value={v.id} /><button className="text-xs text-red-600 underline">Delete</button></form>
        </li>))}</ul>}
      {room ? (
        <div className="grid gap-3 md:grid-cols-2">
          <form method="post" action={`/dashboard/${id}/video`} encType="multipart/form-data" className="space-y-2 rounded-2xl border border-gray-200/80 bg-white p-4">
            <p className="text-sm font-medium">Upload a video</p>
            <input type="file" name="video" accept="video/mp4,video/quicktime" required />
            <input name="title" maxLength={150} placeholder="What it shows (optional)" className="w-full rounded-2xl border border-gray-200/80 bg-white p-3 text-sm" />
            <p className="text-xs text-gray-500">MP4 or iPhone video, up to 100 MB. We convert it for smooth playback on phones and remove location data.</p>
            <button className="btn-primary">Upload</button>
          </form>
          <form action={addLink} className="space-y-2 rounded-2xl border border-gray-200/80 bg-white p-4">
            <input type="hidden" name="bid" value={id} />
            <p className="text-sm font-medium">Or add a YouTube or Instagram link</p>
            <input name="url" type="url" required placeholder="https://youtube.com/watch?v=…" className="w-full rounded-2xl border border-gray-200/80 bg-white p-3 text-sm" />
            <input name="title" maxLength={150} placeholder="What it shows (optional)" className="w-full rounded-2xl border border-gray-200/80 bg-white p-3 text-sm" />
            <button className="btn-primary">Add link</button>
          </form>
        </div>
      ) : <p className="text-sm">Video limit reached for the {b.plan} plan. Upgrade to add more.</p>}
    </section>
  );
}
