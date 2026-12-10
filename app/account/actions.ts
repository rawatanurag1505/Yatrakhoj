"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { confirmChangeMobile, deleteAccount, deleteReview, saveProfile, startChangeMobile } from "@/lib/account";
import { endSession, requireUser } from "@/lib/session";

const to = (msg: string): never => redirect(`/account?msg=${encodeURIComponent(msg)}`);

export async function profile(fd: FormData) {
  const u = await requireUser("/account"), p = fd.get("photo");
  to(await saveProfile(u, String(fd.get("name") ?? ""), p instanceof File ? p : null));
}
export async function startMobile(mobile: string) { return startChangeMobile(await requireUser("/account"), mobile); }
export async function confirmMobile(mobile: string, code: string) {
  const r = await confirmChangeMobile(await requireUser("/account"), mobile, code);
  if (!r.error) revalidatePath("/", "layout");
  return r;
}
export async function removeReview(fd: FormData) {
  await deleteReview(await requireUser("/account"), Number(fd.get("id")));
  revalidatePath("/account");
}
export async function removeAccount(fd: FormData) {
  const u = await requireUser("/account");
  if (fd.get("confirm") !== "DELETE") return to("Type DELETE to confirm.");
  const err = await deleteAccount(u);
  if (err) return to(err);
  await endSession(true);
  redirect("/?msg=" + encodeURIComponent("Your account has been deleted."));
}
