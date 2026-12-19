"use client";
import Image from "@tiptap/extension-image";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useRef, useState } from "react";
import { safeHref } from "@/lib/blog";
import { bodyImage } from "@/app/admin/posts/actions";
import { docToText, textToDoc } from "@/lib/richtext";

// Visual editor for article text. The form still receives the plain text format of lib/blog.ts (see lib/richtext.ts),
// and "Edit as text" shows that text for anyone who prefers typing it.
const btn = "rounded-lg border px-2.5 py-1.5 text-sm font-semibold transition select-none disabled:opacity-40";
const GUIDE = `Leave a blank line between paragraphs and blocks.

## A section heading
**bold text** and [a link](/chopta) or [outside](https://example.com)

- a bullet
- another bullet

1. a numbered step
2. the next step

| Route | Days | From |
| Road from Haridwar | 10 | Rs 22,000 |
| Helicopter | 6 | On request |

> A highlighted note

### A smaller subheading`;

export default function RichEditor({ initial, lang, name = "body" }: { initial: string; lang: string; name?: string }) {
  const [text, setText0] = useState(initial), [source, setSource] = useState(false);
  const setText = (t: string) => { setText0(t); window.dispatchEvent(new CustomEvent("yk-body", { detail: t })); }; // the SEO checklist listens
  const editor = useEditor({
    extensions: [
      // only what the text format can store
      StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false }, italic: false, strike: false, underline: false, code: false, codeBlock: false, horizontalRule: false }),
      Image,
      Table, TableRow, TableHeader, TableCell,
    ],
    content: textToDoc(initial),
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editorProps: { attributes: { class: "editor-surface", lang, "aria-label": "Article text" } },
    onUpdate: ({ editor: e }) => setText(docToText(e.getJSON())),
  });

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
  const pick = async (file?: File) => {
    if (!file || !editor) return;
    const alt = window.prompt("Describe the picture in a few words (shown under it, and read by search engines and screen readers):", "");
    if (alt === null) return;
    setBusy("Uploading…");
    const f = new FormData(); f.set("image", file);
    const r = await bodyImage(f).catch(() => ({ error: "Upload failed. Try again." }));
    setBusy("error" in r ? r.error : "");
    if ("src" in r) editor.chain().focus().setImage({ src: r.src, alt: alt.trim() }).run();
    if (fileRef.current) fileRef.current.value = "";
  };
  const describe = () => {
    const alt = window.prompt("Picture description:", editor?.getAttributes("image").alt ?? "");
    if (alt !== null) editor?.chain().focus().updateAttributes("image", { alt: alt.trim() }).run();
  };
  const to = (visual: boolean) => { if (visual && editor) editor.commands.setContent(textToDoc(text)); setSource(!visual); };
  const B = ({ on, active, children, off }: { on: () => void; active?: boolean; children: React.ReactNode; off?: boolean }) => (
    <button type="button" disabled={off} aria-pressed={active} onMouseDown={(e) => e.preventDefault()} onClick={on} className={`${btn} ${active ? "border-pine-700 bg-pine-800 text-white" : "border-gray-300 bg-white text-gray-700 hover:border-pine-600"}`}>{children}</button>
  );
  const c = () => editor!.chain().focus();

  return (
    <div className="overflow-hidden rounded-xl border border-gray-300 bg-white focus-within:border-pine-600">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-gray-200 bg-gray-50 p-2">
        {!source && editor ? (<>
          <B on={() => c().toggleBold().run()} active={editor.isActive("bold")}><b>B</b></B>
          <B on={link} active={editor.isActive("link")}>Link</B>
          <span className="mx-1 h-5 w-px bg-gray-300" />
          <B on={() => c().toggleHeading({ level: 2 }).run()} active={editor.isActive("heading", { level: 2 })}>Heading</B>
          <B on={() => c().toggleHeading({ level: 3 }).run()} active={editor.isActive("heading", { level: 3 })}>Subheading</B>
          <B on={() => c().toggleBulletList().run()} active={editor.isActive("bulletList")}>• Bullets</B>
          <B on={() => c().toggleOrderedList().run()} active={editor.isActive("orderedList")}>1. Numbers</B>
          <B on={() => c().toggleBlockquote().run()} active={editor.isActive("blockquote")}>Note</B>
          <B on={() => fileRef.current?.click()} off={!!busy && busy === "Uploading…"}>Picture</B>
          {editor.isActive("image") && <B on={describe}>Describe picture</B>}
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
          <textarea name={name} rows={28} value={text} onChange={(e) => setText(e.target.value)} lang={lang} className="block min-h-[28rem] w-full resize-y border-0 px-4 py-3 font-mono text-sm leading-relaxed outline-none" />
          <details className="border-t border-gray-200 px-4 py-2 text-sm text-gray-600"><summary className="cursor-pointer font-semibold">Formatting guide</summary><pre className="mt-2 overflow-x-auto rounded-lg bg-gray-50 p-3 text-xs leading-relaxed whitespace-pre-wrap">{GUIDE}</pre></details>
        </>
      ) : (
        <>
          <input type="hidden" name={name} value={text} />
          <EditorContent editor={editor} />
        </>
      )}
    </div>
  );
}
