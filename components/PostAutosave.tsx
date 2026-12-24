"use client";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

// Saves a new or draft post on the server a moment after typing stops, so it can be picked up from the Posts list on any
// device. The same text is also kept on this device (Drafts.tsx) until the server has it.
export default function PostAutosave({ id }: { id: number | null }) {
  const [postId, setPostId] = useState(id), [note, setNote] = useState("Saves itself as a hidden draft while you type. Save publishes it.");
  const box = useRef<HTMLDivElement>(null), current = useRef(id);

  useEffect(() => {
    const form = box.current!.closest("form")!;
    let timer: ReturnType<typeof setTimeout> | undefined, running: Promise<void> | null = null, dirty = false, first = id !== null, leaving = false, edits = 0, pending = false;
    let lost = ""; // what was sent when no answer came back
    const send = () => {
      if (running) { dirty = true; return running; }
      const data = new FormData(form);
      data.delete("image");
      if (current.current) data.set("id", String(current.current));
      if (first) data.set("first", "1");
      data.set("version", form.dataset.version ?? "");
      if (lost) data.set("lost", lost);
      const sent = JSON.stringify(["title", "excerpt", "body"].map((k) => { const v = String(data.get(k) ?? "").replace(/\r\n/g, "\n"); return k === "title" ? v.trim() : v; }));
      dirty = false;
      pending = false;
      const at = edits;
      running = fetch("/api/drafts/post", { method: "POST", body: data })
        .then(async (r) => {
          const j = (await r.json()) as { id?: number; version?: string; error?: string };
          lost = "";
          if (!r.ok) return setNote(`Not saved online: ${j.error} It is kept on this device.`);
          // no number for a post that has one: it was published or deleted elsewhere
          if (!j.id) return current.current ? setNote("Not saved: this post was changed or published somewhere else. Copy anything you need before reloading.") : undefined;
          first = false;
          if (!current.current) {
            current.current = j.id;
            flushSync(() => setPostId(j.id!)); // the number is part of what the kept copy is filed under
            // so a reload opens this draft instead of an empty new post
            if (!leaving) history.replaceState(null, "", `/admin/posts/${j.id}`);
          }
          form.dataset.version = j.version;
          form.dispatchEvent(new CustomEvent("yk-saved", { bubbles: true, detail: { newer: edits !== at } }));
          setNote(`Draft saved at ${new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`);
        })
        .catch(() => { lost = sent; setNote("Not saved online (no connection). It is kept on this device."); })
        .finally(() => { running = null; if (dirty && !leaving) later(); });
      return running;
    };
    const later = () => { clearTimeout(timer); timer = setTimeout(send, 1500); };
    const changed = () => { edits++; pending = true; later(); };
    // Save pressed while an autosave is on its way: let it finish first, or it could make the post twice or land after Save
    const submit = (e: SubmitEvent) => {
      clearTimeout(timer);
      dirty = false;
      if (running) {
        e.preventDefault();
        e.stopPropagation();
        leaving = true;
        window.dispatchEvent(new Event("yk-held")); // not sent yet: the resubmit below is not a double click
        running.then(() => setTimeout(() => form.requestSubmit(), 0));
      } else leaving = true;
    };
    // a rejected Save leaves the page open: autosave carries on
    const done = () => { leaving = false; };
    const hidden = () => { if (document.visibilityState === "hidden" && pending && !leaving) { clearTimeout(timer); send(); } };
    form.addEventListener("input", changed);
    form.addEventListener("change", changed);
    form.addEventListener("submit", submit);
    window.addEventListener("yk-done", done);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      clearTimeout(timer);
      form.removeEventListener("input", changed); form.removeEventListener("change", changed); form.removeEventListener("submit", submit);
      window.removeEventListener("yk-done", done); document.removeEventListener("visibilitychange", hidden);
    };
  }, [id]);

  return (
    <div ref={box} className="text-sm text-gray-600" role="status">
      {postId && <input type="hidden" name="id" value={postId} />}
      {note}
    </div>
  );
}
