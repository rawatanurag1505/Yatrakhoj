"use client";
import { useEffect, useRef, useState } from "react";

// Live search-engine preview and checklist beside the SEO fields. It reads the form's fields as they change;
// the article text and FAQ count arrive through the "yk-body" / "yk-faq" events the editors send.
type V = { title: string; seoTitle: string; h1: string; metaDescription: string; excerpt: string; keywords: string; imageAlt: string; slug: string; body: string; faqs: number; newImage: boolean };
type Row = [ok: boolean, label: string, detail: string];
const words = (s: string) => s.replace(/\{[^{}]*\}|\{\/\}/g, " ").replace(/[#>*_~|\[\]()`-]/g, " ").split(/\s+/).filter(Boolean).length;

export default function SeoPanel({ host, initialBody, initialFaqs, hasImage }: { host: string; initialBody: string; initialFaqs: number; hasImage: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [v, setV] = useState<V>({ title: "", seoTitle: "", h1: "", metaDescription: "", excerpt: "", keywords: "", imageAlt: "", slug: "", body: initialBody, faqs: initialFaqs, newImage: false });
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const g = (n: string) => (form.elements.namedItem(n) as HTMLInputElement | null)?.value ?? "";
    const read = () => setV((p) => ({ ...p, title: g("title"), seoTitle: g("seoTitle"), h1: g("h1"), metaDescription: g("metaDescription"), excerpt: g("excerpt"), keywords: g("keywords"), imageAlt: g("imageAlt"), slug: g("slug"), newImage: !!(form.elements.namedItem("image") as HTMLInputElement | null)?.files?.length }));
    const body = (e: Event) => setV((p) => ({ ...p, body: (e as CustomEvent<string>).detail }));
    const faq = (e: Event) => setV((p) => ({ ...p, faqs: (e as CustomEvent<number>).detail }));
    read();
    form.addEventListener("input", read); form.addEventListener("change", read);
    window.addEventListener("yk-body", body); window.addEventListener("yk-faq", faq);
    return () => { form.removeEventListener("input", read); form.removeEventListener("change", read); window.removeEventListener("yk-body", body); window.removeEventListener("yk-faq", faq); };
  }, []);

  const metaTitle = (v.seoTitle || v.title).trim(), desc = (v.metaDescription || v.excerpt).trim(), heading = (v.h1 || v.title).trim();
  const h2 = [...v.body.matchAll(/^## (.+)$/gm)].map((m) => m[1]), h3 = (v.body.match(/^#{3,6} /gm) ?? []).length, h1 = (v.body.match(/^# /gm) ?? []).length;
  const kw = v.keywords.split(",")[0].trim().toLowerCase(), has = (s: string) => s.toLowerCase().includes(kw);
  const image = hasImage || v.newImage, n = words(v.body), links = (v.body.match(/\]\(\//g) ?? []).length;
  const first = v.body.replace(/^#+ .*$/gm, "").trim().slice(0, 700);
  const rows: Row[] = [
    [metaTitle.length >= 30 && metaTitle.length <= 60, "Search title", `${metaTitle.length} characters (aim for 30 to 60)`],
    [desc.length >= 70 && desc.length <= 160, "Search description", desc ? `${desc.length} characters (aim for 70 to 160)` : "Empty: write a meta description or a summary"],
    [!!heading && heading.length <= 70, "H1 (the page heading)", heading ? `“${heading.slice(0, 60)}${heading.length > 60 ? "…" : ""}”: one H1 only, set automatically` : "Needs a title"],
    [h2.length >= (n > 300 ? 2 : 1), "H2 section headings", h2.length ? `${h2.length} section${h2.length > 1 ? "s" : ""}` : "None yet: split the text with the Heading button"],
    [!h1, "Only one H1", h1 ? `${h1} H1 in the text, plus the page heading: search engines prefer exactly one` : "The page heading is the only H1"],
    [!h3 || !!h2.length, "Heading order", h3 && !h2.length ? "Smaller headings (H3 and below) need an H2 above them" : "H1, then H2, then H3: in order"],
    [n >= 300, "Length", `${n} words (300 or more reads as a full guide)`],
    [links >= 1, "Links to your own pages", links ? `${links} link${links > 1 ? "s" : ""}` : "Add a link to a destination or listing page"],
    [v.faqs >= 1, "FAQ section", v.faqs ? `${v.faqs} question${v.faqs > 1 ? "s" : ""}, with FAQ markup` : "Add a few questions people ask"],
    [!image || !!v.imageAlt.trim(), "Picture alt text", !image ? "No featured picture yet" : v.imageAlt.trim() ? "Set" : "Describe the picture for search and screen readers"],
    ...(kw ? ([
      [has(metaTitle), "Keyword in the search title", kw],
      [has(desc), "Keyword in the description", kw],
      [has(heading), "Keyword in the H1", kw],
      [has(first), "Keyword in the opening text", kw],
      [h2.some(has), "Keyword in a section heading", kw],
    ] as Row[]) : [[false, "Main keyword", "Add keywords below: the first one is checked"] as Row]),
  ];
  const passed = rows.filter((r) => r[0]).length;
  return (
    <div ref={ref} className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-2 rounded-xl border border-gray-200 bg-white p-4">
        <p className="text-xs font-extrabold tracking-wide text-gray-500 uppercase">How it can look in search</p>
        <p className="truncate text-xs text-gray-600">{host} › blog › {v.slug || "…"}</p>
        <p className="text-lg leading-snug text-[#1a0dab]">{(metaTitle || "Untitled").slice(0, 60)}{metaTitle.length > 60 && "…"} | YatraKhoj</p>
        <p className="text-sm text-gray-700">{desc.slice(0, 160) || "No description yet."}{desc.length > 160 && "…"}</p>
      </div>
      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <p className="text-xs font-extrabold tracking-wide text-gray-500 uppercase">SEO checklist: {passed} of {rows.length}</p>
        <ul className="mt-2 space-y-1.5 text-sm">
          {rows.map(([ok, label, detail]) => (
            <li key={label} className="flex gap-2"><span aria-hidden className={`w-4 shrink-0 text-center font-bold ${ok ? "text-green-600" : "text-orange-500"}`}>{ok ? "✓" : "!"}</span><span><span className="font-semibold text-gray-800">{label}</span> <span className="text-gray-500">· {detail}</span></span></li>
          ))}
        </ul>
      </div>
    </div>
  );
}
