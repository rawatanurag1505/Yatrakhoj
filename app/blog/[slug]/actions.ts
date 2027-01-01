"use server";
import { redirect } from "next/navigation";
import { postComment } from "@/lib/comments";
import { clientIp } from "@/lib/limit";

// [query parameter the save message reads, English, Hindi]
const SAY = {
  live: ["msg", "Your comment is live.", "आपकी टिप्पणी जुड़ गई।"],
  waiting: ["msg", "Thanks! Your comment will appear once it is approved.", "धन्यवाद! मंज़ूरी के बाद आपकी टिप्पणी दिखेगी।"],
  invalid: ["err", "Enter your name and a comment of 3 to 1,000 characters.", "अपना नाम और 3 से 1,000 अक्षरों की टिप्पणी लिखें।"],
  captcha: ["err", "The spam check didn’t finish. Reload or turn off your ad blocker, then post again.", "स्पैम जाँच पूरी नहीं हुई। पेज दोबारा खोलें या ऐड ब्लॉकर बंद करें, फिर भेजें।"],
  limit: ["err", "That is a lot of comments. Please try again later.", "बहुत सारी टिप्पणियाँ हो गईं। थोड़ी देर बाद फिर कोशिश करें।"],
} as const;

export async function addComment(fd: FormData) {
  const slug = String(fd.get("slug")), r = await postComment(slug, fd, await clientIp());
  if (r === "gone") redirect("/blog");
  const [key, en, hi] = SAY[r];
  redirect(`/blog/${encodeURIComponent(slug)}?${key}=${encodeURIComponent(fd.get("lang") === "hi" ? hi : en)}${r === "waiting" ? "&sent=waiting" : ""}#comments`);
}
