"use server";
import { reportReviewBy } from "@/lib/reviews";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getLang } from "@/lib/lang";
import { localize } from "@/lib/langurl";
import { revalidatePath } from "next/cache";
import { checkCaptcha } from "@/lib/captcha";
import { db } from "@/lib/db";
import { postReview, replyToReview as replyTo } from "@/lib/reviews";
import { currentUser } from "@/lib/session";

// stays on /hi/... when the review was written there
const back = async (slug: string, msg: string): Promise<never> => redirect(localize(await getLang(), `/business/${slug}?msg=${encodeURIComponent(msg)}#reviews`));

export async function submitReview(fd: FormData) {
  const slug = String(fd.get("slug"));
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/business/${slug}#reviews`)}`); // AUTH-05
  const check = await checkCaptcha(fd, "review");
  if (check === "fail") await back(slug, "The spam check didn’t finish. Reload or turn off your ad blocker, then submit again.");
  // ponytail: trusts x-real-ip / the last x-forwarded-for hop, i.e. assumes one reverse proxy in front
  const h = await headers(), ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "";
  const r = await postReview(user, {
    slug, rating: Number(fd.get("rating")), text: String(fd.get("text") ?? "").trim(), get: (k) => fd.get(k),
    files: fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0), ip, ua: h.get("user-agent") ?? "", hold: check === "low" ? "spam check" : null,
  });
  if ("error" in r) await back(slug, r.error);
  else {
    revalidatePath(`/business/${slug}`);
    await back(slug, r.message);
  }
}

export async function replyToReview(fd: FormData) {
  const user = await currentUser();
  if (!user) return;
  await replyTo(user, Number(fd.get("id")), String(fd.get("reply") ?? ""));
  revalidatePath(`/business/${fd.get("slug")}`);
}

export async function reportReview(fd: FormData) {
  const slug = String(fd.get("slug"));
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/business/${slug}#reviews`)}`);
  await back(slug, await reportReviewBy(user.id, Number(fd.get("id")), String(fd.get("reason"))));
}
