import { audit } from "@/lib/admin";
import { saveDraft } from "@/lib/blog";
import { canAccess } from "@/lib/roles";
import { currentUser } from "@/lib/session";

// The post editor's autosave (components/PostAutosave.tsx). A route, not a server action: an ended sign-in must answer
// with an error and leave the writer on the page, never redirect them away mid-sentence.
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u || !canAccess(u, "posts")) return Response.json({ error: "Sign in again to save online." }, { status: 401 });
  const form = await req.formData().catch(() => null);
  if (!form) return Response.json({ error: "Nothing to save." }, { status: 400 });
  const f = Object.fromEntries([...form].filter((e): e is [string, string] => typeof e[1] === "string"));
  const id = Number(f.id) || null, post = await saveDraft(id, f, u.id, f.first === "1");
  if (!post) return Response.json({ skipped: true }); // nothing typed yet, or changed or published somewhere else
  if (!id) await audit(u.id, "post.draft", `post:${post.id}`, post.title);
  return Response.json({ id: post.id, version: post.updatedAt.toISOString() });
}
