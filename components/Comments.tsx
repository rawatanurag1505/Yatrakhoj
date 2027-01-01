import { addComment } from "@/app/blog/[slug]/actions";
import { captchaKey } from "@/lib/captcha";
import { db } from "@/lib/db";
import Captcha from "./Captcha";

// ponytail: the newest 100, no paging or replies; add them when an article gets that busy
export default async function Comments({ postId, slug, lang, waiting }: { postId: number; slug: string; lang: "en" | "hi"; waiting: boolean }) {
  const list = await db.comment.findMany({ where: { postId, status: "published" }, orderBy: { id: "desc" }, take: 100 });
  const hi = lang === "hi", key = captchaKey();
  return (
    <section id="comments" aria-labelledby="comments-title" className="scroll-mt-24 space-y-5 border-t border-gray-200 pt-8 text-base">
      <h2 id="comments-title" className="text-2xl font-extrabold tracking-[-0.03em] text-pine-800">{hi ? "टिप्पणियाँ" : "Comments"}{list.length > 0 && <span className="ml-2 font-mono text-sm text-gray-500">{list.length}</span>}</h2>
      {waiting && <p role="status" className="notice">{hi ? "धन्यवाद! मंज़ूरी के बाद आपकी टिप्पणी दिखेगी।" : "Thanks! Your comment will appear once it is approved."}</p>}
      {list.length ? (
        <ul className="divide-y divide-gray-200">
          {list.map((c) => (
            <li key={c.id} className="py-4 break-words">
              <p className="text-sm"><b className="text-pine-800">{c.name}</b> <time className="text-gray-500" dateTime={c.createdAt.toISOString()}>{c.createdAt.toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" })}</time></p>
              <p className="mt-1 whitespace-pre-line">{c.text}</p>
            </li>
          ))}
        </ul>
      ) : <p className="text-gray-500">{hi ? "अभी कोई टिप्पणी नहीं। सबसे पहले आप लिखें।" : "No comments yet. Be the first to write one."}</p>}
      <form action={addComment} className="space-y-4 rounded-[1.125rem] border border-gray-200 bg-white p-5 md:p-6">
        <input type="hidden" name="slug" value={slug} /><input type="hidden" name="lang" value={lang} />
        <div className="field"><label htmlFor="comment-name" className="label">{hi ? "आपका नाम" : "Your name"}</label><input id="comment-name" name="name" required minLength={2} maxLength={60} autoComplete="name" className="input" /></div>
        <div className="field"><label htmlFor="comment-text" className="label">{hi ? "टिप्पणी" : "Comment"}</label><textarea id="comment-text" name="text" required minLength={3} maxLength={1000} rows={4} className="w-full px-3.5 py-3 text-[15px]" /></div>
        <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
        {key && <Captcha siteKey={key} action="comment" lang={lang} />}
        <button className="btn-primary">{hi ? "टिप्पणी भेजें" : "Post comment"}</button>
      </form>
    </section>
  );
}
