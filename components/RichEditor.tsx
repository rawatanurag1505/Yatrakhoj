"use client";
import Image from "@tiptap/extension-image";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { BackgroundColor, Color, FontFamily, FontSize, TextStyle } from "@tiptap/extension-text-style";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useRef, useState } from "react";
import { FONTS, fontKey, hexColor, safeHref, SIZES, sizeKey } from "@/lib/blog";
import { bodyImage } from "@/app/admin/posts/actions";
import { docToText, textToDoc } from "@/lib/richtext";
import { useDraftInput } from "@/lib/useDraftInput";

// Visual editor for article text. The form still receives the plain text format of lib/blog.ts (see lib/richtext.ts),
// and "Edit as text" shows that text for anyone who prefers typing it.
const sel = "rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm font-semibold text-gray-700";
const btn = "rounded-lg border px-2.5 py-1.5 text-sm font-semibold transition select-none disabled:opacity-40";
const GUIDE = `Leave a blank line between paragraphs and blocks.

# H1 (the page title is already an H1, so use sparingly)
## H2 section heading
### H3 subheading, down to ###### H6
**bold**, _italic_, ++underline++, ~~strike~~ and [a link](/chopta) or [outside](https://example.com)

- a bullet
- another bullet

1. a numbered step
2. the next step

| Route | Days | From |
| Road from Haridwar | 10 | Rs 22,000 |
| Helicopter | 6 | On request |

> A highlighted note

{center}Text on its own line starting with {center}, {right} or {justify} is aligned

{size=lg|font=serif|color=#b45309|bg=#fef08a}Styled text{/}  (size: sm lg xl xxl, font: serif mono)

---   (a divider line)

### A smaller subheading`;

export default function RichEditor({ initial, lang, name = "body" }: { initial: string; lang: string; name?: string }) {
  const [text, setText0] = useState(initial), [source, setSource] = useState(false);
  const setText = (t: string) => { setText0(t); window.dispatchEvent(new CustomEvent("yk-body", { detail: t })); }; // the SEO checklist listens
  const editor = useEditor({
    extensions: [
      // only what the text format can store (sizes and fonts: the fixed lists in lib/blog.ts)
      StarterKit.configure({ heading: { levels: [1, 2, 3, 4, 5, 6] }, link: { openOnClick: false }, code: false, codeBlock: false }),
      TextStyle, Color, BackgroundColor, FontFamily, FontSize, TextAlign.configure({ types: ["heading", "paragraph"] }),
      Image,
      Table, TableRow, TableHeader, TableCell,
    ],
    content: textToDoc(initial),
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    // the top margin keeps the typing line clear of the site header and the toolbar that stays on screen
    editorProps: { attributes: { class: "editor-surface", lang, "aria-label": "Article text" }, scrollThreshold: { top: 190, bottom: 20, left: 0, right: 0 }, scrollMargin: { top: 190, bottom: 20, left: 0, right: 0 } },
    onUpdate: ({ editor: e }) => setText(docToText(e.getJSON())),
  });

  const hidden = useDraftInput(text, (v) => { setText(v); editor?.commands.setContent(textToDoc(v)); });
  const link = () => {
    if (!editor) return;
    const url = window.prompt("Link address: a page on this site like /chopta, or https://…\nLeave it empty to remove the link.", editor.getAttributes("link").href ?? "");
    if (url === null) return;
    const chain = editor.chain().focus().extendMarkRange("link");
    if (!url.trim()) { chain.unsetLink().run(); return; }
    const href = safeHref(url.trim());
    if (href) chain.setLink({ href }).run(); else window.alert("Start the address with / or https://");
  };
  const [busy, setBusy] = useState(""), fileRef = useRef<HTMLInputElement>(null);
  const ask = (alt = "", caption = "") => {
    const a = window.prompt("Picture description (alt text): what the picture shows. Read by search engines and screen readers.", alt);
    if (a === null) return null;
    const c = window.prompt("Caption shown under the picture (optional):", caption);
    return c === null ? null : { alt: a.trim(), title: c.replace(/"/g, "'").trim() || "" };
  };
  const pick = async (file?: File) => {
    if (!file || !editor) return;
    const t = ask();
    if (!t) { if (fileRef.current) fileRef.current.value = ""; return; }
    setBusy("Uploading…");
    const f = new FormData(); f.set("image", file);
    const r = await bodyImage(f).catch(() => ({ error: "Upload failed. Try again." }));
    setBusy("error" in r ? r.error : "");
    if ("src" in r) editor.chain().focus().setImage({ src: r.src, ...t }).run();
    if (fileRef.current) fileRef.current.value = "";
  };
  const describe = () => {
    const a = editor?.getAttributes("image"), t = ask(a?.alt ?? "", a?.title ?? "");
    if (t) editor?.chain().focus().updateAttributes("image", t).run();
  };
  const to = (visual: boolean) => { if (visual && editor) editor.commands.setContent(textToDoc(text)); setSource(!visual); };
  const B = ({ on, active, children, off }: { on: () => void; active?: boolean; children: React.ReactNode; off?: boolean }) => (
    <button type="button" disabled={off} aria-pressed={active} onMouseDown={(e) => e.preventDefault()} onClick={on} className={`${btn} ${active ? "border-pine-700 bg-pine-800 text-white" : "border-gray-300 bg-white text-gray-700 hover:border-pine-600"}`}>{children}</button>
  );
  const c = () => editor!.chain().focus();
  const style = String([1, 2, 3, 4, 5, 6].find((l) => editor?.isActive("heading", { level: l })) ?? "p");
  const hl = editor?.getAttributes("textStyle").backgroundColor ?? "";

  // overflow-clip, not -hidden: hidden would stop the toolbar sticking below the header. On a phone the toolbar is one
  // sideways-scrolling row, contained so that its length does not widen the page.
  return (
    <div className="overflow-clip rounded-xl border border-gray-300 bg-white focus-within:border-pine-600">
      <div className="sticky top-16 z-10 flex flex-wrap items-center gap-1.5 border-b border-gray-200 bg-gray-50 p-2 max-md:flex-nowrap max-md:overflow-x-auto max-md:[contain:inline-size] max-md:*:shrink-0">
        {!source && editor ? (<>
          <select aria-label="Font" title="Font" className={sel} value={fontKey(editor.getAttributes("textStyle").fontFamily ?? "") ?? ""} onChange={(e) => (e.target.value ? c().setFontFamily(FONTS[e.target.value]).run() : c().unsetFontFamily().run())}>
            <option value="">Font: Default</option><option value="serif">Serif</option><option value="mono">Monospace</option>
          </select>
          <select aria-label="Text size" title="Text size" className={sel} value={sizeKey(editor.getAttributes("textStyle").fontSize ?? "") ?? ""} onChange={(e) => (e.target.value ? c().setFontSize(SIZES[e.target.value]).run() : c().unsetFontSize().run())}>
            <option value="">Size: Normal</option><option value="sm">Small</option><option value="lg">Large</option><option value="xl">Extra large</option><option value="xxl">Huge</option>
          </select>
          <label className={`${btn} flex cursor-pointer items-center gap-1.5 border-gray-300 bg-white text-gray-700`} title="Text colour">A<input type="color" aria-label="Text colour" className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0" value={hexColor(editor.getAttributes("textStyle").color ?? "") ?? "#000000"} onChange={(e) => c().setColor(e.target.value).run()} /></label>
          <B on={() => (hl ? c().unsetBackgroundColor().run() : c().setBackgroundColor("#fef08a").run())} active={!!hl}><span className="bg-yellow-200 px-1 text-gray-800">Highlight</span></B>
          <input type="color" aria-label="Highlight colour" title="Other highlight colour" className="h-8 w-8 cursor-pointer rounded-lg border border-gray-300 bg-white p-1" value={hexColor(hl) ?? "#fef08a"} onChange={(e) => c().setBackgroundColor(e.target.value).run()} />
          <span className="mx-1 h-5 w-px bg-gray-300" />
          <B on={() => c().toggleBold().run()} active={editor.isActive("bold")}><b>B</b></B>
          <B on={() => c().toggleItalic().run()} active={editor.isActive("italic")}><i>I</i></B>
          <B on={() => c().toggleUnderline().run()} active={editor.isActive("underline")}><u>U</u></B>
          <B on={() => c().toggleStrike().run()} active={editor.isActive("strike")}><s>S</s></B>
          <B on={link} active={editor.isActive("link")}>Link</B>
          <B on={() => c().unsetAllMarks().run()}>Clear style</B>
          <span className="mx-1 h-5 w-px bg-gray-300" />
          {(["left", "center", "right", "justify"] as const).map((a) => <B key={a} on={() => c().setTextAlign(a).run()} active={editor.isActive({ textAlign: a })}>{{ left: "⇤", center: "↔", right: "⇥", justify: "☰" }[a]}<span className="sr-only"> align {a}</span></B>)}
          <span className="mx-1 h-5 w-px bg-gray-300" />
          <select aria-label="Text style" title="Text style" className={sel} value={style} onChange={(e) => (e.target.value === "p" ? c().setParagraph().run() : c().setHeading({ level: Number(e.target.value) as 1 | 2 | 3 | 4 | 5 | 6 }).run())}>
            <option value="p">Paragraph</option>{[1, 2, 3, 4, 5, 6].map((l) => <option key={l} value={l}>Heading {l} (H{l})</option>)}
          </select>
          <B on={() => c().toggleBulletList().run()} active={editor.isActive("bulletList")}>• Bullets</B>
          <B on={() => c().toggleOrderedList().run()} active={editor.isActive("orderedList")}>1. Numbers</B>
          <B on={() => c().toggleBlockquote().run()} active={editor.isActive("blockquote")}>Note</B>
          <B on={() => c().setHorizontalRule().run()}>Divider</B>
          <B on={() => fileRef.current?.click()} off={!!busy && busy === "Uploading…"}>Picture</B>
          {editor.isActive("image") && <B on={describe}>Picture details</B>}
          <B on={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} off={editor.isActive("table")}>Table</B>
          {editor.isActive("table") && (<>
            <span className="mx-1 h-5 w-px bg-gray-300" />
            <B on={() => c().addRowAfter().run()}>+ Row</B><B on={() => c().addColumnAfter().run()}>+ Column</B>
            <B on={() => c().deleteRow().run()}>− Row</B><B on={() => c().deleteColumn().run()}>− Column</B>
            <B on={() => c().deleteTable().run()}>Delete table</B>
          </>)}
          <span className="mx-1 h-5 w-px bg-gray-300" />
          <B on={() => c().undo().run()} off={!editor.can().undo()}>Undo</B><B on={() => c().redo().run()} off={!editor.can().redo()}>Redo</B>
        </>) : !source && <span className="px-1 text-sm text-gray-500">Loading the editor…</span>}
        {busy && <span role="status" className="text-sm text-gray-600">{busy}</span>}
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Choose a picture" onChange={(e) => pick(e.target.files?.[0])} />
        <button type="button" onClick={() => to(source)} className="ml-auto text-sm font-semibold text-pine-700 underline">{source ? "Back to the visual editor" : "Edit as text"}</button>
      </div>
      {source ? (
        <>
          <textarea name={name} data-initial={initial} rows={28} value={text} onChange={(e) => setText(e.target.value)} lang={lang} className="block min-h-[28rem] w-full resize-y border-0 px-4 py-3 font-mono text-sm leading-relaxed outline-none" />
          <details className="border-t border-gray-200 px-4 py-2 text-sm text-gray-600"><summary className="cursor-pointer font-semibold">Formatting guide</summary><pre className="mt-2 overflow-x-auto rounded-lg bg-gray-50 p-3 text-xs leading-relaxed whitespace-pre-wrap">{GUIDE}</pre></details>
        </>
      ) : (
        <>
          <input ref={hidden} data-draft data-initial={initial} type="hidden" name={name} value={text} />
          <EditorContent editor={editor} />
        </>
      )}
    </div>
  );
}
