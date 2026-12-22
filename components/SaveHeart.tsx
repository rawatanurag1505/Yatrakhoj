import { cache } from "react";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Heart } from "@phosphor-icons/react/dist/ssr";
import { currentUser } from "@/lib/session";
import { trackServer } from "@/lib/track-server";
import { savedIds, toggleSaved } from "@/lib/trips";

// one query per request however many cards are on the page
const mine = cache(async () => { const u = await currentUser(); return u ? savedIds(u.id) : null; });

async function toggle(fd: FormData) {
  "use server";
  const u = await currentUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(`/business/${fd.get("slug")}`)}`);
  const id = Number(fd.get("id"));
  const before = (await savedIds(u.id)).has(id);
  const after = await toggleSaved(u.id, id);
  if (after !== before) await trackServer(after ? "save" : "unsave", id);
  revalidatePath("/", "layout");
}

// TRV-03: a heart on a listing card. Saved listings sit in the "Saved" list under My trips.
export default async function SaveHeart({ id, slug, name }: { id: number; slug: string; name: string }) {
  const on = (await mine())?.has(id) ?? false;
  return (
    <form action={toggle} className="pointer-events-auto absolute right-3 bottom-3">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="slug" value={slug} />
      <button aria-pressed={on} aria-label={`${on ? "Remove from saved" : "Save"}: ${name}`} className="grid size-10 place-items-center rounded-full border border-white/60 bg-white/90 text-red-600 shadow hover:bg-white"><Heart size={20} weight={on ? "fill" : "regular"} /></button>
    </form>
  );
}
