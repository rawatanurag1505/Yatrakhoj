"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { confirmChangeMobile, deleteAccount, deleteReview, saveProfile, setEmailLogin, startChangeMobile } from "@/lib/account";
import { limit } from "@/lib/limit";
import { CONFIRM_MESSAGE, sendConfirm } from "@/lib/preferences";
import { createSession, endSession, requireUser } from "@/lib/session";

const to = (msg: string): never => redirect(`/account?msg=${encodeURIComponent(msg)}`);

export async function profile(fd: FormData) {
  const u = await requireUser("/account"), p = fd.get("photo");
  to(await saveProfile(u, String(fd.get("name") ?? ""), p instanceof File ? p : null));
}
export async function startMobile(mobile: string) {
  const u = await requireUser("/account");
  if (!(await limit(`otp-user:${u.id}`, 10, 3600_000))) return { error: "Too many codes requested. Try again later." }; // AUTH-08
  return startChangeMobile(u, mobile);
}
export async function confirmMobile(mobile: string, code: string) {
  const r = await confirmChangeMobile(await requireUser("/account"), mobile, code);
  if (!r.error) revalidatePath("/", "layout");
  return r;
}
export async function emailAndPassword(fd: FormData) {
  const u = await requireUser("/account");
  if (!(await limit(`set-pw:${u.id}`, 10, 3600_000))) return to("Too many changes. Try again later.");
  const r = await setEmailLogin(u, String(fd.get("email") ?? ""), String(fd.get("password") ?? ""));
  if (r.ok) { await endSession(true); await createSession(u.id); } // a new password signs other devices out
  to(r.message);
}
export async function resendConfirmation() {
  const r = await sendConfirm(await requireUser("/account"));
  to(CONFIRM_MESSAGE[r] || "Email isn't available yet.");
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
