"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getLang } from "@/lib/lang";
import { localize } from "@/lib/langurl";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { postReview } from "@/lib/reviews";
import { currentUser, ownBusinesses } from "@/lib/session";

// stays on /hi/... when the review was written there
const back = async (slug: string, msg: string): Promise<never> => redirect(localize(await getLang(), `/business/${slug}?msg=${encodeURIComponent(msg)}#reviews`));

export async function submitReview(fd: FormData) {
  const slug = String(fd.get("slug"));
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/business/${slug}#reviews`)}`); // AUTH-05
  // ponytail: trusts x-real-ip / the last x-forwarded-for hop, i.e. assumes one reverse proxy in front
  const h = await headers(), ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "";
  const r = await postReview(user, {
    slug, rating: Number(fd.get("rating")), text: String(fd.get("text") ?? "").trim(), get: (k) => fd.get(k),
    files: fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0), ip, ua: h.get("user-agent") ?? "",
  });
  if ("error" in r) await back(slug, r.error);
  else {
    revalidatePath(`/business/${slug}`);
    await back(slug, r.message);
  }
}

export async function replyToReview(fd: FormData) {
  const slug = String(fd.get("slug")), reply = String(fd.get("reply") ?? "").trim().slice(0, 1000);
  const user = await currentUser();
  if (!user) return;
  // REV-06: owner, admin, or staff with the reviews permission can reply; one reply, editable
  await db.review.updateMany({ where: { id: Number(fd.get("id")), business: ownBusinesses(user, "reviews") }, data: { reply: reply || null } });
  revalidatePath(`/business/${slug}`);
}

export async function reportReview(fd: FormData) {
  const slug = String(fd.get("slug"));
  if (!(await currentUser())) redirect(`/login?next=${encodeURIComponent(`/business/${slug}#reviews`)}`);
  // ponytail: a counter, not per-user report rows; add a Report table if report spam shows up
  await db.review.updateMany({ where: { id: Number(fd.get("id")), status: "published" }, data: { reports: { increment: 1 } } });
  await back(slug, "Thanks, our team will take a look.");
}
