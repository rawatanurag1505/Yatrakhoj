import { Plus } from "@phosphor-icons/react/dist/ssr";
import Drawer from "@/components/Drawer";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { addVideoLink, mediaOf, removeVideo } from "@/lib/media";
import { currentUser } from "@/lib/session";
import { planLimits } from "@/lib/limits";
import { posterUrl } from "@/lib/videos";

// Same split as Photos: the rules live in lib/media.ts
const myBusiness = async (id: number) => { const user = await currentUser(); return user && mediaOf(user, id); };
const back = (id: number, msg = ""): never => redirect(`/dashboard/${id}?s=media${msg ? `&msg=${encodeURIComponent(msg)}` : ""}#videos`);
const done = (id: number, r: { ok: boolean; message: string; notFound?: boolean }): never => { revalidatePath(`/dashboard/${id}`); return back(id, r.notFound ? "" : r.message); };

async function addLink(fd: FormData) {
  "use server";
  const id = Number(fd.get("bid")), user = await currentUser();
  if (user) done(id, await addVideoLink(user, id, String(fd.get("url") ?? ""), String(fd.get("title") ?? "")));
}

async function remove(fd: FormData) {
  "use server";
  const id = Number(fd.get("bid")), user = await currentUser();
  if (user) done(id, await removeVideo(user, id, Number(fd.get("vid")), String(fd.get("reason") ?? "")));
}

const label = { youtube: "YouTube", instagram: "Instagram", upload: "Uploaded" } as Record<string, string>;
const state = { queued: "Processing…", processing: "Processing…", failed: "Couldn't process this file. Delete it and try another MP4." } as Record<string, string>;

export default async function Videos({ id }: { id: number }) {
  const b = await myBusiness(id);
  if (!b) return null;
  const me = await currentUser(), why = !!me?.isAdmin && b.ownerId !== me.id;
  const limit = (await planLimits(b.plan)).videos, room = b.videos.length < limit;
  return (
    <section id="videos" className="scroll-mt-24 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight">Videos ({b.videos.length}/{limit})</h2>
        {room && <Drawer label="Add video" icon={<Plus size={16} />}>
          <div className="space-y-8">
          <form method="post" action={`/dashboard/${id}/video`} encType="multipart/form-data" className="space-y-4">
            <p className="text-sm font-medium">Upload a video</p>
            <label className="block space-y-1 text-sm font-semibold text-gray-700"><span className="block">Choose a video</span><input type="file" name="video" accept="video/mp4,video/quicktime" required /></label>
            <label className="block space-y-1 text-sm font-semibold text-gray-700"><span className="block">What it shows (optional)</span><input name="title" maxLength={150} className="w-full rounded-2xl border border-gray-200/80 bg-white p-3 text-sm" /></label>
            <p className="text-xs text-gray-500">MP4 or iPhone video, up to 100 MB. We convert it for smooth playback on phones and remove location data.</p>
            <button className="btn-primary h-11 w-full">Upload</button>
          </form>
          <form action={addLink} className="space-y-4">
            <input type="hidden" name="bid" value={id} />
            <p className="text-sm font-medium">Or add a YouTube or Instagram link</p>
            <label className="block space-y-1 text-sm font-semibold text-gray-700"><span className="block">YouTube link</span><input name="url" type="url" required placeholder="https://youtube.com/watch?v=…" className="w-full rounded-2xl border border-gray-200/80 bg-white p-3 text-sm" /></label>
            <label className="block space-y-1 text-sm font-semibold text-gray-700"><span className="block">What it shows (optional)</span><input name="title" maxLength={150} className="w-full rounded-2xl border border-gray-200/80 bg-white p-3 text-sm" /></label>
            <button className="btn-primary h-11 w-full">Add link</button>
          </form>
        </div>
        </Drawer>}
      </div>
      {!!b.videos.length && <ul className="divide-y divide-gray-200 rounded-2xl border border-gray-200/80 bg-white text-sm">{b.videos.map((v) => (
        <li key={v.id} className="flex items-center gap-3 p-3">
          {v.kind === "upload" && v.status === "ready" ? <img src={posterUrl(v.ref)} alt="" className="h-12 w-20 rounded object-cover" /> : <span className="grid h-12 w-20 place-items-center rounded bg-gray-100 text-xs text-gray-500">{label[v.kind]}</span>}
          <div className="min-w-0 flex-1"><p className="truncate font-medium">{v.title}</p><p className={`text-xs ${v.status === "failed" ? "text-red-700" : "text-gray-500"}`}>{state[v.status] ?? label[v.kind]}</p></div>
          <form action={remove}><input type="hidden" name="bid" value={id} /><input type="hidden" name="vid" value={v.id} />{why && <input name="reason" required maxLength={300} placeholder="Why remove it?" aria-label="Reason" className="mr-1 h-7 w-32 px-2 text-xs" />}<button className="text-xs text-red-600 underline">Delete</button></form>
        </li>))}</ul>}
      {!room && <p className="text-sm">Video limit reached for the {b.plan} plan. Upgrade to add more.</p>}
    </section>
  );
}
