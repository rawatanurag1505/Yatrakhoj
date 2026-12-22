"use server";
import { notFound, redirect } from "next/navigation";
import { audit, reason, requireAdmin } from "@/lib/admin";
import type { Lang } from "@/lib/i18n";
import { deletePage, isPageSlug, PAGE_DEFS, savePage, setPagePublished, type PageInput } from "@/lib/pages";

const langOf = (v: FormDataEntryValue | null): Lang => (v === "hi" ? "hi" : "en");
// a function declaration, so TypeScript knows nothing runs after a call
function editorUrl(slug: string, lang: Lang, key: "msg" | "err", text: string): never {
  redirect(`/admin/pages/${slug}?lang=${lang}&${key}=${encodeURIComponent(text)}`);
}

function jsonList(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== "string") return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export async function save(fd: FormData) {
  const admin = await requireAdmin("pages");
  const slug = String(fd.get("slug") ?? ""), lang = langOf(fd.get("lang"));
  if (!isPageSlug(slug)) redirect("/admin/pages?err=Unknown+page");
  const def = PAGE_DEFS[slug], s = (k: string) => String(fd.get(k) ?? "");
  const content: Record<string, unknown> = {};
  if (def.kind === "rich") {
    content.title = s("title"); content.intro = s("intro"); content.body = s("body");
  } else {
    for (const sec of def.sections ?? []) for (const field of sec.fields) {
      const raw = fd.get(field.key);
      if (field.type === "lines") content[field.key] = typeof raw === "string" ? raw.split(/\r?\n/).map((x) => x.trim()).filter(Boolean) : [];
      else if (field.type === "items" || field.type === "faqs") content[field.key] = jsonList(raw);
      else content[field.key] = typeof raw === "string" ? raw : "";
    }
  }
  const input: PageInput = { published: fd.get("published") === "1", seoTitle: s("seoTitle"), metaDescription: s("metaDescription"), content };
  const res = await savePage(slug, lang, input);
  if (!res.ok) editorUrl(slug, lang, "err", res.errors.slice(0, 3).join(" "));
  await audit(admin.id, "page.save", `page:${slug}:${lang}`, `${def.label} · ${res.value.published ? "published" : "draft"}`);
  editorUrl(slug, lang, "msg", res.value.published ? "Saved and published." : "Saved as a draft: visitors still see the built-in copy.");
}

export async function publish(fd: FormData) {
  const admin = await requireAdmin("pages");
  const slug = String(fd.get("slug") ?? ""), lang = langOf(fd.get("lang")), on = fd.get("published") === "1";
  if (!isPageSlug(slug)) redirect("/admin/pages?err=Unknown+page");
  if (!(await setPagePublished(slug, lang, on))) redirect("/admin/pages?err=Save+the+page+before+publishing");
  await audit(admin.id, on ? "page.publish" : "page.unpublish", `page:${slug}:${lang}`, `${PAGE_DEFS[slug].label} · ${lang === "hi" ? "Hindi" : "English"}`);
  redirect(`/admin/pages?msg=${encodeURIComponent(on ? "Published." : "Unpublished: the built-in copy is shown again.")}`);
}

export async function reset(fd: FormData) {
  const admin = await requireAdmin("pages");
  const slug = String(fd.get("slug") ?? ""), lang = langOf(fd.get("lang"));
  if (!isPageSlug(slug)) notFound();
  const why = reason(fd);
  if (!why) editorUrl(slug, lang, "err", "Say why the override is being reset.");
  await deletePage(slug, lang);
  await audit(admin.id, "page.reset", `page:${slug}:${lang}`, `${PAGE_DEFS[slug].label} · ${why}`);
  editorUrl(slug, lang, "msg", "Reset to the built-in copy.");
}
