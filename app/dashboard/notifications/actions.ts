"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dropPushSub as drop, OPT_KEYS, saveEmailPref, savePrefs as save, savePushSub as savePush } from "@/lib/preferences";
import { pushReady } from "@/lib/push";
import { requireUser } from "@/lib/session";

// The rules live in lib/preferences.ts (the app API shares them)
// NOT-05: each ticked box is a recorded opt-in for this user's own (OTP-verified) mobile; unticked removes it
export async function savePrefs(f: FormData) {
  const u = await requireUser("/dashboard/notifications");
  // the push boxes aren't on the page unless push is set up, so their absence isn't an untick
  await save(u, Object.fromEntries(OPT_KEYS.filter((k) => pushReady() || !k.startsWith("push")).map((k) => [k, f.get(k) === "on"])));
  revalidatePath("/dashboard/notifications");
}

export async function savePushSub(raw: unknown) {
  const u = await requireUser("/dashboard/notifications");
  if (!(await savePush(u, raw))) throw new Error("Invalid push subscription");
}
export async function dropPushSub(endpoint: string) {
  await drop(await requireUser("/dashboard/notifications"), endpoint);
}

// ANL-07
export async function saveEmail(f: FormData) {
  const u = await requireUser("/dashboard/notifications");
  redirect("/dashboard/notifications?msg=" + encodeURIComponent((await saveEmailPref(u, String(f.get("email") ?? ""), f.get("summary") === "on")).message));
}
